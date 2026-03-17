"use client";

import { useState } from "react";
import { api } from "~/trpc/react";

type Status = "pending" | "won" | "lost" | "void";

const STATUS_CONFIG: Record<Status, { label: string; pill: string; bar: string; payout: string }> = {
  pending: { label: "Pending", pill: "bg-amber-500/15 text-amber-300 border-amber-500/25",  bar: "bg-amber-500",  payout: "text-white"         },
  won:     { label: "Won",     pill: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25", bar: "bg-emerald-500", payout: "text-emerald-400" },
  lost:    { label: "Lost",    pill: "bg-red-500/15 text-red-300 border-red-500/20",         bar: "bg-red-500",    payout: "text-red-400/70"     },
  void:    { label: "Void",    pill: "bg-white/5 text-white/30 border-white/10",             bar: "bg-white/20",   payout: "text-white/40"       },
};

const PAGE_SIZE = 10;

export function MyTickets() {
  const [statusFilter, setStatusFilter] = useState<Status | undefined>(undefined);
  const [offset, setOffset] = useState(0);

  const { data, isLoading } = api.tickets.list.useQuery({
    status: statusFilter,
    limit:  PAGE_SIZE,
    offset,
  });

  const tickets = data?.records ?? [];
  const total   = data?.total ?? 0;
  const hasMore = offset + PAGE_SIZE < total;
  const hasPrev = offset > 0;

  function handleFilterChange(s: Status | undefined) {
    setStatusFilter(s);
    setOffset(0);
  }

  return (
    <div className="space-y-4">

      {/* Header + filters */}
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/25">
          My Tickets
        </p>
        <div className="flex items-center gap-0.5 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
          {([undefined, "pending", "won", "lost"] as const).map((s) => (
            <button
              key={s ?? "all"}
              onClick={() => handleFilterChange(s)}
              className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-all ${
                statusFilter === s
                  ? "bg-white/10 text-white shadow-sm"
                  : "text-white/35 hover:text-white/70"
              }`}
            >
              {s ?? "All"}
            </button>
          ))}
        </div>
      </div>

      {/* Loading skeletons */}
      {isLoading && (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && tickets.length === 0 && (
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] py-10 text-center">
          <p className="text-2xl mb-2">🎯</p>
          <p className="text-sm text-white/25">No tickets yet — place a bet above.</p>
        </div>
      )}

      {/* Ticket cards */}
      <div className="space-y-2">
        {tickets.map((t, i) => {
          const cfg = STATUS_CONFIG[t.status as Status] ?? STATUS_CONFIG.pending;
          const isParlay = t.selections.length > 1;

          return (
            <div
              key={i}
              className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03] transition-colors hover:bg-white/[0.05]"
            >
              {/* Status accent bar */}
              <div className={`absolute left-0 top-0 h-full w-[3px] ${cfg.bar}`} />

              <div className="pl-4 pr-4 pt-3 pb-3 ml-1">
                {/* Top row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cfg.pill}`}>
                      {cfg.label}
                    </span>
                    <span className="text-xs text-white/30">
                      {isParlay
                        ? <>{t.selections.length}-leg parlay <span className="font-mono text-white/50">@{t.combined_odds.toFixed(2)}</span></>
                        : <span className="font-mono text-white/50">@{t.combined_odds.toFixed(2)}</span>
                      }
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-mono text-sm font-bold leading-none ${cfg.payout}`}>
                      {t.potential_payout.toFixed(2)}
                      <span className="ml-1 text-[10px] font-normal opacity-60">uUSDC</span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/25">to win</p>
                  </div>
                </div>

                {/* Selections */}
                <div className="mt-2.5 space-y-1">
                  {t.selections.map((leg, j) => (
                    <div key={j} className="flex items-center justify-between gap-4">
                      <p className="truncate text-sm font-medium text-white/80">
                        {leg.home_team}
                        <span className="mx-1.5 text-white/20">vs</span>
                        {leg.away_team}
                      </p>
                      <p className="shrink-0 text-xs text-white/40">
                        {leg.selection}
                        <span className="ml-1 font-mono text-emerald-400/70">@{leg.odds.toFixed(2)}</span>
                      </p>
                    </div>
                  ))}
                </div>

                {/* Footer */}
                <div className="mt-2.5 flex items-center gap-3 text-[10px] text-white/20">
                  <span>Stake <span className="font-mono text-white/35">{t.stake} uUSDC</span></span>
                  <span>·</span>
                  <span>{new Date(t.submitted_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {(hasPrev || hasMore) && (
        <div className="flex items-center justify-between text-xs text-white/30">
          <button
            disabled={!hasPrev}
            onClick={() => setOffset((o) => o - PAGE_SIZE)}
            className="disabled:opacity-20 hover:text-white transition-colors"
          >
            ← Previous
          </button>
          <span>{offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}</span>
          <button
            disabled={!hasMore}
            onClick={() => setOffset((o) => o + PAGE_SIZE)}
            className="disabled:opacity-20 hover:text-white transition-colors"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
