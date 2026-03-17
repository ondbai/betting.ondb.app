"use client";

import { api } from "~/trpc/react";

export function AdminPanel() {
  const utils = api.useUtils();
  const { data: stats } = api.admin.platformStats.useQuery();
  const { data: bySport } = api.admin.statsBySport.useQuery();

  const poll = api.admin.poll.useMutation({
    onSuccess: async () => {
      await utils.sports.invalidate();
      await utils.admin.invalidate();
    },
  });

  return (
    <div className="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-white/40">
          Admin
        </h2>
        <button
          onClick={() => poll.mutate()}
          disabled={poll.isPending}
          className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-40"
        >
          {poll.isPending ? "Polling..." : "Poll Odds Now"}
        </button>
      </div>

      {poll.data && (
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          Polled at {poll.data.polled_at} — {poll.data.total_events} events,{" "}
          {poll.data.total_odds} odds records written.
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-center">
            <p className="text-xl font-bold text-white">{stats.events.total_events ?? 0}</p>
            <p className="text-xs text-white/40">Events</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-center">
            <p className="text-xl font-bold text-white">{stats.odds.total_odds_records ?? 0}</p>
            <p className="text-xs text-white/40">Odds Records</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-center">
            <p className="text-xl font-bold text-white">{stats.tickets.total_tickets ?? 0}</p>
            <p className="text-xs text-white/40">Tickets</p>
          </div>
        </div>
      )}

      {bySport?.eventsBySport && bySport.eventsBySport.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/30">
            Events by Sport
          </p>
          <div className="space-y-1">
            {bySport.eventsBySport.map((row: Record<string, unknown>, i: number) => (
              <div key={i} className="flex justify-between text-sm">
                <span className="text-white/60">{String(row.sport_key)}</span>
                <span className="font-mono text-white">{String(row.event_count)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
