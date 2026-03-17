"use client";

import { useState } from "react";
import { api } from "~/trpc/react";

interface Props {
  selectedSport: string | null | undefined;
  onSelect: (key: string) => void;
}

const SPORT_ICONS: Record<string, string> = {
  americanfootball_nfl:  "🏈",
  americanfootball_ncaaf:"🏈",
  basketball_nba:        "🏀",
  basketball_ncaab:      "🏀",
  soccer_epl:            "⚽",
  soccer_uefa_champs_league: "⚽",
  baseball_mlb:          "⚾",
  icehockey_nhl:         "🏒",
  tennis_atp_aus_open:   "🎾",
  mma_mixed_martial_arts:"🥊",
};

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      className={`shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`}
    >
      <path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SportsList({ selectedSport, onSelect }: Props) {
  const { data: sports = [], isLoading } = api.sports.list.useQuery({ activeOnly: true });

  // Group by sport group
  const groups = sports.reduce<Record<string, typeof sports>>((acc, sport) => {
    const g = sport.group ?? "Other";
    acc[g] = acc[g] ?? [];
    acc[g]!.push(sport);
    return acc;
  }, {});

  // Start with the group containing the selected sport open; all others closed
  const initialOpen = () => {
    const selected = sports.find((s) => s.key === selectedSport);
    return selected ? new Set([selected.group ?? "Other"]) : new Set(Object.keys(groups));
  };

  const [openGroups, setOpenGroups] = useState<Set<string>>(initialOpen);

  const toggleGroup = (group: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      next.has(group) ? next.delete(group) : next.add(group);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-2 p-2">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="h-8 animate-pulse rounded-lg bg-white/5" />
        ))}
      </div>
    );
  }

  if (sports.length === 0) {
    return (
      <p className="px-3 py-4 text-xs text-white/30">
        No sports — run seed:sports first.
      </p>
    );
  }

  return (
    <nav className="space-y-1">
      {Object.entries(groups).map(([group, items]) => {
        const isOpen = openGroups.has(group);
        return (
          <div key={group}>
            {/* Accordion header */}
            <button
              onClick={() => toggleGroup(group)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/5"
            >
              <span className="text-xs font-semibold uppercase tracking-widest text-white/40">
                {group}
              </span>
              <ChevronIcon open={isOpen} />
            </button>

            {/* Accordion body */}
            {isOpen && (
              <div className="mt-0.5 space-y-0.5">
                {items.map((sport) => (
                  <button
                    key={sport.key}
                    onClick={() => onSelect(sport.key)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      selectedSport === sport.key
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "text-white/60 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span className="text-sm leading-none">
                      {SPORT_ICONS[sport.key] ?? "🎯"}
                    </span>
                    <span className="truncate">{sport.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
