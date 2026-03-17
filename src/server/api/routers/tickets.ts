/**
 * Tickets router — bet submission and history.
 *
 * Showcases:
 *  - db.store() with x402 paymentCallback for write-gated on-chain storage
 *  - QueryBuilder with multiple chained .whereField() conditions
 *  - .runAggregate() for multi-aggregation in one HTTP round-trip
 *  - .groupBy().count() for breakdown by status
 *  - .groupBy().run() for multi-agg per group in one request
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { db } from "~/server/db";
import { PaymentRequiredError } from "@onchaindb/sdk";
import type { X402Quote, X402PaymentCallbackResult } from "@onchaindb/sdk";

// Signed EIP-712 authorization from the client (Phase 3 input)
const paymentSchema = z.object({
  signature: z.string(),
  authorization: z.object({
    from:        z.string(),
    to:          z.string(),
    value:       z.string(),
    validAfter:  z.string(),
    validBefore: z.string(),
    nonce:       z.string(),
  }),
  network: z.string(),
});

// Wallet address is required for write operations
const walletRequired = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.walletAddress) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Connect your wallet to place bets." });
  }
  return next({ ctx: { ...ctx, walletAddress: ctx.walletAddress } });
});

export const ticketsRouter = createTRPCRouter({

  /**
   * Submit a bet — writes an on-chain ticket record.
   * potential_payout = stake × odds (rounded to 2dp).
   *
   * x402 two-phase flow:
   *   Phase 1 (no payment field): db.store() without callback → PaymentRequiredError →
   *     returns { needsPayment: true, quote } to client for signing.
   *   Phase 3 (with payment field): db.store() with a callback that immediately returns
   *     the pre-signed X402FacilitatorPaymentResult → SDK builds X-PAYMENT and retries.
   */
  submit: walletRequired
    .input(
      z.object({
        selections: z.array(z.object({
          event_id:      z.string(),
          sport_key:     z.string(),
          home_team:     z.string(),
          away_team:     z.string(),
          commence_time: z.string(),
          bookmaker_key: z.string(),
          market:        z.string(),
          selection:     z.string(),
          odds:          z.number().positive(),
        })).min(1),
        combined_odds: z.number().positive(),
        stake:         z.number().positive().max(10_000),
        payment:       paymentSchema.optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { payment, selections, combined_odds, stake } = input;
      const potential_payout = Math.round(stake * combined_odds * 100) / 100;

      const record = {
        selections,
        combined_odds,
        stake,
        potential_payout,
        wallet_address: ctx.walletAddress,
        status:         "pending",
        submitted_at:   new Date().toISOString(),
      };

      // Build payment callback if client provided signed authorization (Phase 3)
      const paymentCallback = payment
        ? async (_quote: X402Quote): Promise<X402PaymentCallbackResult> => ({
            network:          payment.network,
            chainType:        "evm" as const,
            paymentMethod:    "x402-facilitator" as const,
            evmAuthorization: payment,
          })
        : undefined;

      try {
        const result = await db.store(
          { collection: "tickets", data: [record] },
          paymentCallback,
        );

        return {
          needsPayment:     false as const,
          transaction_hash: result.transaction_hash,
          block_height:     result.block_height,
          potential_payout,
        };
      } catch (e: any) {
        if (e.paymentRequired) {
          return { needsPayment: true as const, ...e };
        }
        throw e;
      }
    }),

  /** List tickets for the connected wallet, optionally filtered by status */
  list: publicProcedure
    .input(
      z.object({
        status: z.enum(["pending", "won", "lost", "void"]).optional(),
        limit:  z.number().min(1).max(100).default(20),
        offset: z.number().min(0).default(0),
      })
    )
    .query(async ({ input, ctx }) => {
      const qb = db
        .queryBuilder()
        .collection("tickets")
        .sortBy("submitted_at", "desc")
        .limit(input.limit)
        .offset(input.offset);

      // Scope to caller's wallet when connected; return empty if not
      if (!ctx.walletAddress) {
        return { records: [], total: 0 };
      }
      qb.whereField("wallet_address").equals(ctx.walletAddress);

      if (input.status) {
        qb.whereField("status").equals(input.status);
      }

      // Query as unknown so we can handle both the old flat schema and the new selections array
      const res = await qb.execute<Record<string, unknown>>();

      type NormalizedTicket = {
        selections: Array<{
          event_id: string; sport_key: string; home_team: string; away_team: string;
          commence_time: string; bookmaker_key: string; market: string; selection: string; odds: number;
        }>;
        combined_odds: number;
        stake: number;
        potential_payout: number;
        status: string;
        submitted_at: string;
      };

      const records: NormalizedTicket[] = res.records.map((r) => {
        // New format: has selections array
        if (Array.isArray(r.selections)) {
          return r as unknown as NormalizedTicket;
        }
        // Old flat format: wrap single-event fields into a selections array
        return {
          selections: [{
            event_id:      r.event_id      as string,
            sport_key:     r.sport_key     as string,
            home_team:     r.home_team     as string,
            away_team:     r.away_team     as string,
            commence_time: r.commence_time as string,
            bookmaker_key: r.bookmaker_key as string,
            market:        r.market        as string ?? "h2h",
            selection:     r.selection     as string,
            odds:          r.odds          as number,
          }],
          combined_odds:    r.odds          as number,
          stake:            r.stake         as number,
          potential_payout: r.potential_payout as number,
          status:           r.status        as string,
          submitted_at:     r.submitted_at  as string,
        };
      });

      return { records, total: res.total };
    }),

  /**
   * Aggregate stats for the ticket dashboard panel.
   *
   * Returns in a single HTTP request to OnDB (runAggregate):
   *   - total bet count
   *   - total staked
   *   - average stake
   *   - maximum stake
   *
   * Plus a grouped breakdown by status using groupBy().run().
   */
  stats: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.walletAddress) {
      return { total_bets: 0, total_staked: 0, avg_stake: 0, max_stake: 0, total_payout: 0, by_status: [] };
    }

    // Single round-trip for all global aggregates — scoped to this wallet
    const agg = await db
      .queryBuilder()
      .collection("tickets")
      .whereField("wallet_address").equals(ctx.walletAddress)
      .runAggregate({
        total_bets:   { "$count": "*" },
        total_staked: { "$sum": "stake" },
        avg_stake:    { "$avg": "stake" },
        max_stake:    { "$max": "stake" },
        total_payout: { "$sum": "potential_payout" },
      });

    // Per-status breakdown — also scoped to this wallet
    const byStatus = await db
      .queryBuilder()
      .collection("tickets")
      .whereField("wallet_address").equals(ctx.walletAddress)
      .groupBy("status")
      .run({
        count:        { "$count": "*" },
        total_staked: { "$sum": "stake" },
      });

    return {
      total_bets:   agg.total_bets   ?? 0,
      total_staked: agg.total_staked ?? 0,
      avg_stake:    agg.avg_stake    ?? 0,
      max_stake:    agg.max_stake    ?? 0,
      total_payout: agg.total_payout ?? 0,
      by_status: byStatus as Array<{
        status: string;
        count: number;
        total_staked: number;
      }>,
    };
  }),

  /**
   * Tickets by sport — how many bets per sport.
   * Uses groupBy().count() for a simple breakdown.
   */
  bySport: publicProcedure.query(async () => {
    return db
      .queryBuilder()
      .collection("tickets")
      .groupBy("sport_key")
      .count();
  }),

  /**
   * High-value pending bets (stake > 100) — uses comparison operator.
   */
  highStakePending: publicProcedure.query(async () => {
    const res = await db
      .queryBuilder()
      .collection("tickets")
      .whereField("status").equals("pending")
      .whereField("stake").greaterThan(100)
      .sortBy("stake", "desc")
      .limit(10)
      .execute<{
        event_id: string;
        home_team: string;
        away_team: string;
        selection: string;
        odds: number;
        stake: number;
        potential_payout: number;
        submitted_at: string;
      }>();

    return res.records;
  }),
});
