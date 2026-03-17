/** The Odds API v4 client — https://the-odds-api.com/liveapi/guides/v4/ */

const BASE_URL = "https://api.the-odds-api.com/v4";

// ─── Response shapes ─────────────────────────────────────────────────────────

export interface OddsSport {
  key: string;
  group: string;
  title: string;
  description: string;
  active: boolean;
  has_outrights: boolean;
}

export interface OddsOutcome {
  name: string;
  price: number;
  point?: number;
}

export interface OddsMarket {
  key: string;
  last_update: string;
  outcomes: OddsOutcome[];
}

export interface OddsBookmaker {
  key: string;
  title: string;
  last_update: string;
  markets: OddsMarket[];
}

export interface OddsEvent {
  id: string;
  sport_key: string;
  sport_title: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers?: OddsBookmaker[];
}

// ─── Client ──────────────────────────────────────────────────────────────────

export class OddsApiClient {
  constructor(private readonly apiKey: string) {}

  private async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const url = new URL(`${BASE_URL}${path}`);
    url.searchParams.set("apiKey", this.apiKey);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }

    const res = await fetch(url.toString(), { next: { revalidate: 0 } });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`OddsAPI ${res.status}: ${text}`);
    }

    // Surface remaining quota so we can log it
    const remaining = res.headers.get("x-requests-remaining");
    const used = res.headers.get("x-requests-last");
    if (remaining !== null) {
      console.log(`[odds-api] quota remaining=${remaining} used_this_req=${used}`);
    }

    return res.json() as Promise<T>;
  }

  /** Fetch all sports (active + inactive). No quota cost. */
  async listSports(all = false): Promise<OddsSport[]> {
    const params: Record<string, string> = {};
    if (all) params.all = "true";
    return this.get<OddsSport[]>("/sports/", params);
  }

  /**
   * Fetch upcoming events with h2h odds for a given sport.
   * Cost: 1 credit per market × region.
   */
  async getOdds(
    sportKey: string,
    options: {
      regions?: string;
      markets?: string;
      oddsFormat?: "decimal" | "american";
    } = {}
  ): Promise<OddsEvent[]> {
    return this.get<OddsEvent[]>(`/sports/${sportKey}/odds/`, {
      regions:    options.regions    ?? "us,uk,eu",
      markets:    options.markets    ?? "h2h",
      oddsFormat: options.oddsFormat ?? "decimal",
      dateFormat: "iso",
    });
  }
}

/** Sports we actively poll — add/remove as needed */
export const POLLED_SPORTS = [
  "americanfootball_nfl",
  "basketball_nba",
  "soccer_epl",
  "baseball_mlb",
  "icehockey_nhl",
] as const;

export type PolledSport = (typeof POLLED_SPORTS)[number];
