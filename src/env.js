import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]),
    /** OnDB broker endpoint (e.g. http://localhost:9092) */
    ONDB_ENDPOINT: z.string().url(),
    /** App write key (X-App-Key) — required for store operations */
    ONDB_APP_KEY: z.string().min(1),
    /** App ID registered in OnDB */
    ONDB_APP_ID: z.string().min(1),
    /** The Odds API key — https://the-odds-api.com */
    ODDS_API_KEY: z.string().min(1),
  },
  client: {
    /** Privy app ID — get one at https://console.privy.io */
    NEXT_PUBLIC_PRIVY_APP_ID: z.string().min(1).optional(),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    ONDB_ENDPOINT: process.env.ONDB_ENDPOINT,
    ONDB_APP_KEY: process.env.ONDB_APP_KEY,
    ONDB_APP_ID: process.env.ONDB_APP_ID,
    ODDS_API_KEY: process.env.ODDS_API_KEY,
    NEXT_PUBLIC_PRIVY_APP_ID: process.env.NEXT_PUBLIC_PRIVY_APP_ID,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
