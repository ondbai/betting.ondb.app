/**
 * scripts/seed-sports.ts
 *
 * Stage 2: Pull the full sports list from The Odds API and write every entry
 * into OnDB's 'sports' collection.
 *
 * Run after setup.ts:
 *   npx tsx scripts/seed-sports.ts
 *
 * Showcases:
 *  - db.store() for bulk writes (all sports in one payload)
 *  - The Odds API /v4/sports/ endpoint (no quota cost)
 */

import "dotenv/config";
import { createClient } from "@onchaindb/sdk";

const ODDS_API_KEY = process.env.ODDS_API_KEY!;
const ONDB_ENDPOINT = process.env.ONDB_ENDPOINT!;
const ONDB_APP_KEY  = process.env.ONDB_APP_KEY!;
const ONDB_APP_ID   = process.env.ONDB_APP_ID!;

const db = createClient({
  endpoint: ONDB_ENDPOINT,
  appKey:   ONDB_APP_KEY,
  appId:    ONDB_APP_ID,
});

interface OddsSport {
  key: string;
  group: string;
  title: string;
  description: string;
  active: boolean;
  has_outrights: boolean;
}

async function fetchSports(): Promise<OddsSport[]> {
  const url = `https://api.the-odds-api.com/v4/sports/?apiKey=${ODDS_API_KEY}&all=true`;
  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Odds API error ${res.status}: ${await res.text()}`);
  }

  const remaining = res.headers.get("x-requests-remaining");
  console.log(`   quota remaining: ${remaining ?? "unknown"}`);

  return res.json() as Promise<OddsSport[]>;
}

async function main() {
  console.log("🌐  Fetching sports list from The Odds API...");
  const sports = await fetchSports();
  console.log(`   Found ${sports.length} sports (active + inactive)\n`);

  const synced_at = new Date().toISOString();

  // Write all sports to OnDB in a single store() call.
  // The SDK sends one atomic transaction containing all records.
  console.log(`📝  Writing ${sports.length} sports to OnDB 'sports' collection...`);

  console.log(JSON.stringify(sports, null, 2));

  const result = await db.store({
    collection: "sports",
    data: sports.map((s) => ({
      key:           s.key,
      group:         s.group,
      title:         s.title,
      description:   s.description,
      active:        s.active,
      has_outrights: s.has_outrights,
      synced_at,
    })),
  });

  console.log(`   ✓ Stored — tx: ${result.transaction_hash}`);
  console.log(`   block: ${result.block_height} | celestia: ${result.celestia_height}\n`);

  // Verify: query back the stored sports using QueryBuilder
  console.log("🔍  Verifying — querying active sports from OnDB...");
  const stats = await db
    .queryBuilder()
    .collection("sports")
    .whereField("active").isTrue()
    .runAggregate({
      total:  { "$count": "*" },
    });

  console.log(`   Active sports in DB: ${stats.total}`);

  const byGroup = await db
    .queryBuilder()
    .collection("sports")
    .whereField("active").isTrue()
    .groupBy("group")
    .count();

  console.log("   By group:");
  for (const [group, count] of Object.entries(byGroup)) {
    console.log(`     ${group}: ${count}`);
  }

  console.log("\n✅  Sports seeded. Run the poller next to pull events + odds.\n");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
