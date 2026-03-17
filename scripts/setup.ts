/**
 * scripts/setup.ts
 *
 * One-time setup script — run before the app starts.
 *
 * Showcases:
 *  1. Collection creation with sharding (events, odds sharded by sport_key)
 *  2. Index creation (btree indexes for fast lookups)
 *  3. Write-price index on tickets.stake (field_value model — cost ∝ bet size)
 *  4. Materialized view (best odds per event, grouped from odds collection)
 *
 * Usage:
 *   npx tsx scripts/setup.ts
 */

import "dotenv/config";
import { createClient } from "@onchaindb/sdk";

const db = createClient({
  endpoint: process.env.ONDB_ENDPOINT!,
  appKey:   process.env.ONDB_APP_KEY!,
  appId:    process.env.ONDB_APP_ID!,
});

async function main() {
  console.log("🔧  Setting up money_shredder collections...\n");

  // ─── 1. Sports collection ─────────────────────────────────────────────────
  // Small, mostly-static dataset. No sharding needed.
  console.log("📦  Creating 'sports' collection...");
  await db.syncCollection({
    name: "sports",
    fields: {
      key:           { type: "string",  index: true, unique: true },
      group:         { type: "string",  index: true },
      title:         { type: "string",  index: true },
      description:   { type: "string", index: true },
      active:        { type: "boolean", index: true },
      has_outrights: { type: "boolean", index: true },
      synced_at:     { type: "date",    index: true },
    },
  });
  console.log("   ✓ sports\n");

  // ─── 2. Events collection ─────────────────────────────────────────────────
  // High volume: one record per live/upcoming game per sport.
  // Sharded by sport_key (discrete) so each sport lands in its own shard —
  // a query for "all NFL games" scans only the NFL shard.
  console.log("📦  Creating 'events' collection (sharded by sport_key)...");
  await db.syncCollection({
    name: "events",
    fields: {
      id:            { type: "string",  index: true, unique: true },
      sport_key:     { type: "string",  index: true },
      sport_title:   { type: "string",  index: true },
      commence_time: { type: "date",    index: true },
      home_team:     { type: "string",  index: true },
      away_team:     { type: "string",  index: true },
      status:        { type: "string",  index: true }, // upcoming | live | completed
      polled_at:     { type: "date",    index: true },
    },
    sharding: {
      keys: [
        { field: "sport_key", type: "discrete" },
      ],
      // Allow cross-shard scans so the dashboard can still show "all sports"
      enforce_in_queries: false,
    },
  });
  console.log("   ✓ events\n");

  // ─── 3. Odds collection ───────────────────────────────────────────────────
  // One record per (event, bookmaker, market). Very high volume — also
  // sharded by sport_key so odds queries align with their event shard.
  console.log("📦  Creating 'odds' collection (sharded by sport_key)...");
  await db.syncCollection({
    name: "odds",
    fields: {
      event_id:         { type: "string",  index: true },
      sport_key:        { type: "string",  index: true },
      bookmaker_key:    { type: "string",  index: true },
      bookmaker_title:  { type: "string", index: true },
      market:           { type: "string",  index: true }, // h2h | spreads | totals
      home_odds:        { type: "number",  index: true },
      away_odds:        { type: "number",  index: true },
      draw_odds:        { type: "number", index: true },
      updated_at:       { type: "date",    index: true },
    },
    sharding: {
      keys: [
        { field: "sport_key", type: "discrete" },
      ],
      enforce_in_queries: false,
    },
  });
  console.log("   ✓ odds\n");

  // ─── 4. Tickets collection ────────────────────────────────────────────────
  // User-submitted bets. Moderate volume, no sharding required.
  console.log("📦  Creating 'tickets' collection...");
  await db.createCollection({
    name: "tickets",
    fields: {
      event_id:        { type: "string",  index: true },
      sport_key:       { type: "string",  index: true },
      home_team:       { type: "string", index: true },
      away_team:       { type: "string", index: true },
      commence_time:   { type: "date", index: true },
      bookmaker_key:   { type: "string",  index: true },
      market:          { type: "string",  index: true },
      selection:       { type: "string", index: true },  // team name or draw
      odds:            { type: "number", index: true },
      stake:           { type: "number",  index: true },
      potential_payout:{ type: "number", index: true },
      status:          { type: "string",  index: true }, // pending | won | lost | void
      submitted_at:    { type: "date",    index: true },
    },
  });
  console.log("   ✓ tickets\n");

  // ─── 5. Composite indexes ─────────────────────────────────────────────────
  // Fine-grained indexes for the most common query patterns.
  console.log("🔑  Creating additional indexes...");

  const dbManager = db.database();

  // events: filter by sport + upcoming games sorted by time
  await dbManager.createIndex({
    name:        "events_sport_time_idx",
    collection:  "events",
    field_name:  "commence_time",
    index_type:  "btree",
  });

  // odds: look up all bookmakers for a given event
  await dbManager.createIndex({
    name:        "odds_event_bookmaker_idx",
    collection:  "odds",
    field_name:  "event_id",
    index_type:  "btree",
  });

  // tickets: user dashboard — sort by newest first, filter by status
  await dbManager.createIndex({
    name:        "tickets_submitted_status_idx",
    collection:  "tickets",
    field_name:  "submitted_at",
    index_type:  "btree",
  });

  console.log("   ✓ indexes\n");

  // ─── 6. Write-price index on tickets.stake ────────────────────────────────
  // Charges the writer a fee proportional to the bet's stake value every time
  // a ticket is stored on-chain. The cost is derived from the `stake` field
  // using the `field_value` pricing model — so a $100 bet costs more to write
  // than a $1 bet, aligning on-chain write cost with the economic value of the
  // operation. This is what makes the on-chain bets truly trustless and
  // economically sound.
  console.log("💰  Creating write-price index on tickets.stake...");
  await dbManager.createWriteIndex(
    "tickets",
    "stake",
    { pricing_model: "field_value" },
    { name: "tickets_stake_write_price_idx" }
  );
  console.log("   ✓ tickets_stake_write_price_idx\n");

  // ─── 7. Materialized view ─────────────────────────────────────────────────
  // Groups the odds collection by event_id + sport_key and computes the best
  // (MAX) available odds across all bookmakers for h2h markets, plus a
  // distinct bookmaker count. Single-collection view — no SQL needed.
  console.log("🗂️   Creating 'best_odds_per_event' materialized view...");
  try {
    await dbManager.deleteView("best_odds_per_event");
    console.log("   ↩  Dropped existing view.");
  } catch {
    // View didn't exist yet — that's fine
  }
  await dbManager.createView(
    "best_odds_per_event",
    ["odds"],
    {
      find: {
        market: { is: "h2h" },
      },
      select: {},
      group_by: ["event_id", "sport_key"],
      aggregate: {
        best_home_odds:   { "$max": "home_odds" },
        best_away_odds:   { "$max": "away_odds" },
        best_draw_odds:   { "$max": "draw_odds" },
        bookmaker_count:  { "$countDistinct": "bookmaker_key" },
      },
    }
  );
  console.log("   ✓ best_odds_per_event\n");

  console.log("✅  Setup complete — ready to seed sports and start polling.\n");
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
