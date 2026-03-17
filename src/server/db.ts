import "server-only";
import { createClient } from "@onchaindb/sdk";
import { env } from "~/env";

/**
 * Singleton OnDB client for the money_shredder app.
 *
 * Provides:
 *  - db.store()          — write records on-chain
 *  - db.queryBuilder()   — Scepter query engine (server-side filters, aggregations, joins)
 *  - db.database()       — schema management (indexes, views)
 *  - db.createCollection() — collection + shard setup
 */
const globalForDb = globalThis as unknown as { db: ReturnType<typeof createClient> };

export const db = globalForDb.db ?? createClient({
  endpoint: env.ONDB_ENDPOINT,
  appKey:   env.ONDB_APP_KEY,
  appId:    env.ONDB_APP_ID,
});

if (process.env.NODE_ENV !== "production") globalForDb.db = db;
