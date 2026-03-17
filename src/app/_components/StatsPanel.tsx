"use client";

import { api } from "~/trpc/react";

export function StatsPanel() {
  const { data: stats, isLoading } = api.tickets.stats.useQuery();

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-24 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-16 animate-pulse rounded-2xl bg-white/5" />
      </div>
    );
  }

  if (!stats) return null;

  const wonRow  = stats.by_status.find((r) => r.status === "won");
  const lostRow = stats.by_status.find((r) => r.status === "lost");
  const pendRow = stats.by_status.find((r) => r.status === "pending");

  const total = stats.total_bets || 1;
  const wonPct  = ((wonRow?.count  ?? 0) / total) * 100;
  const lostPct = ((lostRow?.count ?? 0) / total) * 100;
  const pendPct = ((pendRow?.count ?? 0) / total) * 100;

  return (
    <div className="space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/25">
        Your Book
      </p>

      {/* Primary stats strip */}
      <div className="grid grid-cols-4 divide-x divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-white/[0.03] overflow-hidden">
        {[
          { label: "Total Bets",     value: String(stats.total_bets),                  mono: false },
          { label: "Total Staked",   value: stats.total_staked.toFixed(2),              mono: true  },
          { label: "Avg Stake",      value: stats.avg_stake.toFixed(2),                 mono: true  },
          { label: "Open Exposure",  value: stats.total_payout.toFixed(2),              mono: true  },
        ].map(({ label, value, mono }) => (
          <div key={label} className="flex flex-col items-center justify-center py-5 px-3 gap-1">
            <span className={`text-2xl font-bold leading-none text-emerald-400 ${mono ? "font-mono" : ""}`}>
              {value}
            </span>
            {mono && (
              <span className="text-[9px] font-semibold uppercase tracking-widest text-emerald-400/40">uUSDC</span>
            )}
            <span className="mt-1 text-[10px] text-white/30 tracking-wide">{label}</span>
          </div>
        ))}
      </div>

      {/* Performance bar */}
      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-5 py-4 space-y-3">
        <div className="flex items-center justify-between text-[10px] text-white/30 uppercase tracking-widest">
          <span>Performance</span>
          <span>{stats.total_bets} bets total</span>
        </div>

        {/* Segmented bar */}
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          {wonPct > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all duration-700"
              style={{ width: `${wonPct}%` }}
            />
          )}
          {lostPct > 0 && (
            <div
              className="h-full bg-red-500 transition-all duration-700"
              style={{ width: `${lostPct}%` }}
            />
          )}
          {pendPct > 0 && (
            <div
              className="h-full bg-amber-500/70 transition-all duration-700"
              style={{ width: `${pendPct}%` }}
            />
          )}
        </div>

        <div className="flex items-center gap-5">
          {[
            { label: "Won",     count: wonRow?.count  ?? 0, color: "text-emerald-400", dot: "bg-emerald-500"  },
            { label: "Lost",    count: lostRow?.count ?? 0, color: "text-red-400",     dot: "bg-red-500"      },
            { label: "Pending", count: pendRow?.count ?? 0, color: "text-amber-400",   dot: "bg-amber-500/70" },
          ].map(({ label, count, color, dot }) => (
            <div key={label} className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
              <span className={`text-xs font-semibold ${color}`}>{count}</span>
              <span className="text-[10px] text-white/30">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
