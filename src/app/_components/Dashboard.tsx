"use client";

import { useState } from "react";
import { SportsList }                    from "./SportsList";
import { EventsTable, type Selection }   from "./EventsTable";
import { BetSlip }                       from "./BetSlip";
import { StatsPanel }                    from "./StatsPanel";
import { MyTickets }                     from "./MyTickets";
import { AdminPanel }                    from "./AdminPanel";
import { WalletButton }                  from "./WalletButton";
import { PaymentGateDialog }             from "./PaymentGateDialog";

type Tab = "events" | "tickets" | "admin";

export function Dashboard() {
  const [selectedSport, setSelectedSport] = useState<string | undefined>(undefined);
  const [tab, setTab]                     = useState<Tab>("events");
  const [selections, setSelections]       = useState<Selection[]>([]);

  /** Toggle a pick: add, replace same-event, or remove if same exact pick */
  function handleToggle(s: Selection) {
    setSelections((prev) => {
      const idx = prev.findIndex((p) => p.event_id === s.event_id);
      if (idx === -1) return [...prev, s];                                 // new event → add
      if (prev[idx]!.selection === s.selection) return prev.filter((_, i) => i !== idx); // same pick → remove
      return prev.map((p, i) => (i === idx ? s : p));                     // different pick → replace
    });
  }

  function handleRemove(eventId: string) {
    setSelections((prev) => prev.filter((s) => s.event_id !== eventId));
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0f0d] text-white">
      <PaymentGateDialog />
      {/* Header */}
      <header className="border-b border-white/10 px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">💸</span>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">Money Shredder</h1>
              <p className="text-xs text-white/30">Sports betting on Celestia via OnDB</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <WalletButton />
            <nav className="flex gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
              {(["events", "tickets", "admin"] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
                    tab === t
                      ? "bg-emerald-500 text-black"
                      : "text-white/50 hover:text-white"
                  }`}
                >
                  {t}
                  {t === "tickets" && selections.length > 0 && (
                    <span className="ml-1.5 rounded-full bg-emerald-500/30 px-1.5 text-xs text-emerald-300">
                      {selections.length}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 p-6">

        {tab === "events" && (
          <>
            {/* Sports sidebar */}
            <aside className="hidden w-52 shrink-0 md:block">
              <div className="sticky top-6 max-h-[calc(100vh-5rem)] overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] py-2">
                <SportsList
                  selectedSport={selectedSport}
                  onSelect={setSelectedSport}
                />
              </div>
            </aside>

            {/* Events list */}
            <main className="min-w-0 flex-1">
                <EventsTable
                  sportKey={selectedSport}
                  selections={selections}
                  onToggle={handleToggle}
                />
            </main>

            {/* Bet slip column — always visible */}
            <aside className="hidden w-72 shrink-0 lg:block">
              <div className="sticky top-6 max-h-[calc(100vh-5rem)]">
                <BetSlip
                  selections={selections}
                  onRemove={handleRemove}
                  onClear={() => setSelections([])}
                />
              </div>
            </aside>
          </>
        )}

        {tab === "tickets" && (
          <div className="w-full space-y-8">
            <StatsPanel />
            <MyTickets />
          </div>
        )}

        {tab === "admin" && (
          <div className="w-full ">
            <AdminPanel />
          </div>
        )}
      </div>
    </div>
  );
}
