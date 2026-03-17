/**
 * Odds poller — fetches live events + odds from The Odds API and writes them
 * to OnDB. Called by /api/poll on demand (or via a cron job in production).
 *
 * Showcases:
 *  - db.store() with bulk data (multiple events per sport in one call)
 *  - QueryBuilder.whereField() + .execute() to check existing records
 *  - Multi-collection writes across events + odds collections
 */

import { db } from "~/server/db";
import { OddsApiClient, POLLED_SPORTS, type OddsEvent, type OddsBookmaker } from "~/server/odds-api";
import { env } from "~/env";

export interface PollResult {
  sport: string;
  eventsWritten: number;
  oddsWritten: number;
  error?: string;
}

/** Flatten bookmaker odds into one OddsDoc per bookmaker × market */
function flattenOdds(event: OddsEvent, polledAt: string) {
  const docs: Record<string, unknown>[] = [];

  for (const bookmaker of event.bookmakers ?? []) {
    for (const market of bookmaker.markets) {
      const homeOutcome = market.outcomes.find((o) => o.name === event.home_team);
      const awayOutcome = market.outcomes.find((o) => o.name === event.away_team);
      const drawOutcome = market.outcomes.find((o) => o.name === "Draw");

      docs.push({
        event_id:        event.id,
        sport_key:       event.sport_key,
        bookmaker_key:   bookmaker.key,
        bookmaker_title: bookmaker.title,
        market:          market.key,
        home_odds:       homeOutcome?.price ?? null,
        away_odds:       awayOutcome?.price ?? null,
        draw_odds:       drawOutcome?.price ?? null,
        updated_at:      bookmaker.last_update,
        polled_at:       polledAt,
      });
    }
  }

  return docs;
}

/** Poll one sport and write events + odds to OnDB */
async function pollSport(
  client: OddsApiClient,
  sportKey: string,
  polledAt: string
): Promise<PollResult> {
  try {
    const events = await client.getOdds(sportKey, {
      regions:    "us,uk,eu",
      markets:    "h2h",
      oddsFormat: "decimal",
    });

    if (events.length === 0) {
      return { sport: sportKey, eventsWritten: 0, oddsWritten: 0 };
    }

    // Write events (strip bookmaker detail — stored separately in odds)
    const eventDocs = events.map((e) => ({
      id:            e.id,
      sport_key:     e.sport_key,
      sport_title:   e.sport_title,
      commence_time: e.commence_time,
      home_team:     e.home_team,
      away_team:     e.away_team,
      status:        "upcoming",
      polled_at:     polledAt,
    }));

    await db.store({ collection: "events", data: eventDocs });

    // Write all odds docs for this sport in one store() call
    const oddsDocs = events.flatMap((e) => flattenOdds(e, polledAt));

    if (oddsDocs.length > 0) {
      await db.store({ collection: "odds", data: oddsDocs });
    }

    return {
      sport:         sportKey,
      eventsWritten: eventDocs.length,
      oddsWritten:   oddsDocs.length,
    };
  } catch (err) {
    return {
      sport:         sportKey,
      eventsWritten: 0,
      oddsWritten:   0,
      error:         err instanceof Error ? err.message : String(err),
    };
  }
}

/** Run a full poll cycle across all configured sports */
export async function runPollCycle(): Promise<PollResult[]> {
  const client = new OddsApiClient(env.ODDS_API_KEY);
  const polledAt = new Date().toISOString();

  // Poll sports sequentially to respect rate limits
  const results: PollResult[] = [];
  for (const sport of POLLED_SPORTS) {
    const result = await pollSport(client, sport, polledAt);
    results.push(result);
    console.log(
      `[poller] ${sport}: ${result.eventsWritten} events, ${result.oddsWritten} odds` +
        (result.error ? ` — ERROR: ${result.error}` : "")
    );
  }

  return results;
}
