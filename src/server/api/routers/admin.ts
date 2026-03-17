/**
 * Admin router — manual poll trigger and platform statistics.
 *
 * Showcases:
 *  - runPollCycle() triggered from a tRPC mutation
 *  - Cross-collection aggregations with .runAggregate()
 *  - .groupBy('sport_key').run() for multi-agg per sport
 *  - Querying the materialized view via db.database().queryView()
 */

import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { db } from "~/server/db";
import { runPollCycle } from "~/server/poller";

export const adminRouter = createTRPCRouter({

  /**
   * Trigger a full odds-poll cycle and return a per-sport report.
   * In production this would be protected by an admin session check.
   */
  poll: publicProcedure.mutation(async () => {
    const results = await runPollCycle();
    return {
      polled_at: new Date().toISOString(),
      results,
      total_events: results.reduce((s, r) => s + r.eventsWritten, 0),
      total_odds:   results.reduce((s, r) => s + r.oddsWritten, 0),
    };
  }),

  /**
   * Platform-wide statistics — all aggregations in two HTTP requests.
   *
   * Request 1: three aggregations on 'events' (one round-trip via runAggregate)
   * Request 2: three aggregations on 'odds'   (one round-trip via runAggregate)
   */
  platformStats: publicProcedure.query(async () => {
    const [eventStats, oddsStats, ticketStats] = await Promise.all([
      db.queryBuilder().collection("events").runAggregate({
        total_events:    { "$count": "*" },
        unique_sports:   { "$countDistinct": "sport_key" },
      }),
      db.queryBuilder().collection("odds").runAggregate({
        total_odds_records:  { "$count": "*" },
        avg_home_odds:       { "$avg": "home_odds" },
        max_home_odds:       { "$max": "home_odds" },
      }),
      db.queryBuilder().collection("tickets").runAggregate({
        total_tickets:  { "$count": "*" },
        total_staked:   { "$sum": "stake" },
        avg_stake:      { "$avg": "stake" },
      }),
    ]);

    return {
      events:  eventStats,
      odds:    oddsStats,
      tickets: ticketStats,
    };
  }),

  /**
   * Per-sport event + odds breakdown — grouped multi-agg in one request each.
   */
  statsBySport: publicProcedure.query(async () => {
    const [eventsBySport, oddsCountBySport] = await Promise.all([
      db.queryBuilder().collection("events").groupBy("sport_key").run({
        event_count: { "$count": "*" },
      }),
      db.queryBuilder().collection("odds").groupBy("sport_key").run({
        odds_records:  { "$count": "*" },
        avg_home_odds: { "$avg": "home_odds" },
      }),
    ]);

    return { eventsBySport, oddsCountBySport };
  }),
});
