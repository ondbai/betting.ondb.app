/**
 * POST /api/poll — trigger a full odds-poll cycle.
 *
 * In production wire this to a cron service (Vercel Cron, GitHub Actions, etc.).
 * Guards with a shared secret so only authorised callers can trigger it.
 */

import { NextRequest, NextResponse } from "next/server";
import { runPollCycle } from "~/server/poller";
import { env } from "~/env";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Simple shared-secret guard — set CRON_SECRET in production
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const results = await runPollCycle();

  return NextResponse.json({
    polled_at:    new Date().toISOString(),
    results,
    total_events: results.reduce((s, r) => s + r.eventsWritten, 0),
    total_odds:   results.reduce((s, r) => s + r.oddsWritten, 0),
  });
}
