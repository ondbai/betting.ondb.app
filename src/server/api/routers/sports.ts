/**
 * Sports router — events & odds queries.
 *
 * Showcases:
 *  - QueryBuilder.whereField() chaining
 *  - .limit() / .offset() for pagination
 *  - .sortBy() for ordering
 *  - Server-side join: events ↔ odds via joinMany()
 *  - .whereCondition() with LogicalOperator.Or for multi-value filter
 *  - db.database().queryView() for the materialized view
 */

import { z } from "zod";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { db } from "~/server/db";
import { LogicalOperator, FieldConditionBuilder } from "@onchaindb/sdk";

export const sportsRouter = createTRPCRouter({

  /** List all sports stored in OnDB (seeded by scripts/seed-sports.ts) */
  list: publicProcedure
    .input(z.object({ activeOnly: z.boolean().default(true) }))
    .query(async ({ input }) => {
      const qb = db.queryBuilder().collection("sports").sortBy("group");

      if (input.activeOnly) {
        qb.whereField("active").equals(true);
      }

      const res = await qb.execute<{
        key: string;
        group: string;
        title: string;
        description: string;
        active: boolean;
        has_outrights: boolean;
      }>();

      return res.records;
    }),

  /**
   * List upcoming events for one or more sport keys.
   * Joins h2h odds from the odds collection server-side so the client
   * receives events + their bookmaker odds in a single HTTP request.
   */
  listEvents: publicProcedure
    .input(
      z.object({
        sportKeys: z.array(z.string()).min(0),
        limit:     z.number().min(1).max(100).default(20),
        offset:    z.number().min(0).default(0),
      })
    )
    .query(async ({ input }) => {
      const qb = db
        .queryBuilder()
        .collection("events")
        .whereField("status").equals("upcoming")
        // Server-side join: for each event, attach all h2h odds records
          .serverJoin("odds", "odds", {
              select: {},
              find: {
                  "event_id": { is: "$data.id"}
              }
          })
        .sortBy("commence_time", "asc")
        .limit(input.limit)
        .offset(input.offset);

      if (input.sportKeys.length === 1) {
          qb.whereField("sport_key").equals(input.sportKeys[0]!);
      } else if(input.sportKeys.length) {
          qb.whereField("sport_key").in(input.sportKeys);
      }

      const res = await qb.execute<{
        id: string;
        sport_key: string;
        sport_title: string;
        commence_time: string;
        home_team: string;
        away_team: string;
        status: string;
        odds: Array<{
          bookmaker_key: string;
          home_odds: number;
          away_odds: number;
          draw_odds: number | null;
        }>;
      }>();

      return { records: res.records, total: res.total };
    }),

  /**
   * Best-odds view — reads from the 'best_odds_per_event' materialized view.
   * Kept for the Admin panel stats display.
   */
  bestOdds: publicProcedure
    .input(
      z.object({
        sportKey: z.string().optional(),
        limit:    z.number().min(1).max(50).default(10),
      })
    )
    .query(async ({ input }) => {
      const res = await db.database().queryView<{
        event_id: string;
        sport_key: string;
        best_home_odds: number;
        best_away_odds: number;
        best_draw_odds: number | null;
        bookmaker_count: number;
      }>("best_odds_per_event", {
        find: input.sportKey ? { sport_key: { is: input.sportKey } } : {},
        limit: input.limit,
      });

      return res.data ?? [];
    }),
});
