"use client";

import { api } from "~/trpc/react";

interface OddsRecord {
  bookmaker_key: string;
  home_odds: number;
  away_odds: number;
  draw_odds: number | null;
}

interface EventRecord {
  id: string;
  sport_key: string;
  sport_title: string;
  home_team: string;
  away_team: string;
  commence_time: string;
  odds: OddsRecord[];
}

export interface Selection {
  event_id: string;
  sport_key: string;
  sport_title: string;
  home_team: string;
  away_team: string;
  commence_time: string;
  bookmaker_key: string;
  market: string;
  selection: string;
  odds: number;
}

interface Props {
  sportKey: string | undefined;
  selections: Selection[];
  onToggle: (s: Selection) => void;
}

function formatTime(iso: string) {
  const d = new Date(iso);
  const today    = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const sameDay = (a: Date, b: Date) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();

  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  if (sameDay(d, today))    return `Today, ${time}`;
  if (sameDay(d, tomorrow)) return `Tomorrow, ${time}`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + `, ${time}`;
}

function calcBest(records: OddsRecord[]) {
  if (!records?.length) return { home: null, away: null, draw: null, bookmakers: 0 };
  return {
    home:       Math.max(...records.map((o) => o.home_odds)),
    away:       Math.max(...records.map((o) => o.away_odds)),
    draw:       records.some((o) => o.draw_odds)
                  ? Math.max(...records.map((o) => o.draw_odds ?? 0))
                  : null,
    bookmakers: new Set(records.map((o) => o.bookmaker_key)).size,
  };
}

/** Abbreviate long team names to fit inside odds buttons */
function abbr(name: string, max = 10): string {
  if (name.length <= max) return name;
  // Try last word first (e.g. "New England Patriots" → "Patriots")
  const last = name.split(" ").at(-1)!;
  if (last.length <= max) return last;
  return last.slice(0, max - 1) + "…";
}

function OddsBtn({
  label,
  sublabel,
  odds,
  active,
  onClick,
}: {
  label: string;
  sublabel: string;
  odds: number | null;
  active: boolean;
  onClick: () => void;
}) {
  if (!odds) {
    return (
      <div className="flex h-14 w-20 flex-col items-center justify-center rounded-lg bg-white/[0.03]">
        <span className="text-lg text-white/15">—</span>
      </div>
    );
  }
  return (
    <button
      onClick={onClick}
      className={`flex h-14 w-20 flex-col items-center justify-center rounded-lg transition-all ${
        active
          ? "bg-emerald-500 text-black ring-1 ring-emerald-400"
          : "bg-white/[0.06] text-white hover:bg-white/[0.11]"
      }`}
    >
      <span className={`mb-0.5 max-w-[72px] truncate px-1 text-[10px] font-medium ${active ? "opacity-70" : "opacity-40"}`}>
        {sublabel}
      </span>
      <span className="font-mono text-base font-bold leading-none">{odds.toFixed(2)}</span>
      <span className={`mt-0.5 text-[9px] font-semibold uppercase tracking-widest ${active ? "opacity-60" : "opacity-20"}`}>
        {label}
      </span>
    </button>
  );
}

function EventRow({
  event,
  selections,
  onToggle,
}: {
  event: EventRecord;
  selections: Selection[];
  onToggle: (s: Selection) => void;
}) {
  const { home, away, draw, bookmakers } = calcBest(event.odds);
  const sel = selections.find((s) => s.event_id === event.id);

  function pick(selection: string, odds: number): Selection {
    return {
      event_id:      event.id,
      sport_key:     event.sport_key,
      sport_title:   event.sport_title,
      home_team:     event.home_team,
      away_team:     event.away_team,
      commence_time: event.commence_time,
      bookmaker_key: "best",
      market:        "h2h",
      selection,
      odds,
    };
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl border transition-colors ${
        sel
          ? "border-emerald-500/25 bg-emerald-950/20"
          : "border-white/[0.07] bg-[#0d1710] hover:bg-[#0f1c12]"
      }`}
    >
      {/* Selected accent bar */}
      {sel && (
        <div className="absolute inset-y-0 left-0 w-0.5 bg-emerald-500" />
      )}

      <div className="flex items-center gap-4 px-5 py-4">
        {/* Left: meta + teams */}
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-white/30">
              {event.sport_title}
            </span>
            <span className="text-white/15">·</span>
            <span className="text-[10px] text-white/25">
              {formatTime(event.commence_time)}
            </span>
            {bookmakers > 0 && (
              <>
                <span className="text-white/15">·</span>
                <span className="text-[10px] text-white/20">
                  {bookmakers} {bookmakers === 1 ? "book" : "books"}
                </span>
              </>
            )}
          </div>

          <p className="text-sm font-semibold leading-snug text-white">
            {event.home_team}
          </p>
          <div className="my-0.5 flex items-center gap-1.5">
            <span className="text-[10px] text-white/20">vs</span>
          </div>
          <p className="text-sm leading-snug text-white/60">
            {event.away_team}
          </p>
        </div>

        {/* Right: odds grid */}
        <div className="flex shrink-0 gap-1.5">
          <OddsBtn
            label="1"
            sublabel={abbr(event.home_team)}
            odds={home}
            active={sel?.selection === event.home_team}
            onClick={() => home && onToggle(pick(event.home_team, home))}
          />
          {draw !== null && (
            <OddsBtn
              label="X"
              sublabel="Draw"
              odds={draw}
              active={sel?.selection === "Draw"}
              onClick={() => draw && onToggle(pick("Draw", draw))}
            />
          )}
          <OddsBtn
            label="2"
            sublabel={abbr(event.away_team)}
            odds={away}
            active={sel?.selection === event.away_team}
            onClick={() => away && onToggle(pick(event.away_team, away))}
          />
        </div>
      </div>
    </div>
  );
}

export function EventsTable({ sportKey, selections, onToggle }: Props) {
  const { data, isLoading } = api.sports.listEvents.useQuery(
    { sportKeys: sportKey ? [sportKey] : [], limit: 20, offset: 0 },
    { enabled: true }
  );

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-white/[0.04]" />
        ))}
      </div>
    );
  }

  const events = data?.records ?? [];

  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-white/[0.07] bg-[#0d1710] p-8 text-center text-white/30">
        No upcoming events — run the poller from the Admin tab.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {events.map((event) => (
        <EventRow
          key={event.id}
          event={event}
          selections={selections}
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}
