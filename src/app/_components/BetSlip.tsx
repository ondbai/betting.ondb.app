"use client";

import { useState } from "react";
import { api } from "~/trpc/react";
import { usePrivyWallet } from "~/hooks/usePrivyWallet";
import { waitForSigner } from "~/lib/auth/request-signer";
import { requestPayment } from "~/lib/payment-gate";
import type { Selection } from "./EventsTable";

interface Props {
  selections: Selection[];
  onRemove: (eventId: string) => void;
  onClear: () => void;
}

export function BetSlip({ selections, onRemove, onClear }: Props) {
  const [stake, setStake]     = useState<string>("10");
  const [error, setError]     = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced]   = useState(false);
  const { isConnected, connect, isConnecting } = usePrivyWallet();
  const utils = api.useUtils();

  const stakeNum    = parseFloat(stake) || 0;
  const totalQuote  = selections.reduce((prod, s) => prod * s.odds, 1);
  const totalPayout = stakeNum * totalQuote;

  /** Submit the whole slip as one record, handling x402 payment if required. */
  async function submitSlip() {
    const slipInput = {
      selections: selections.map((s) => ({
        event_id:      s.event_id,
        sport_key:     s.sport_key,
        home_team:     s.home_team,
        away_team:     s.away_team,
        commence_time: s.commence_time,
        bookmaker_key: s.bookmaker_key,
        market:        s.market,
        selection:     s.selection,
        odds:          s.odds,
      })),
      combined_odds: totalQuote,
      stake:         stakeNum,
    };

    // Phase 1: attempt without payment
    const res1 = await utils.client.tickets.submit.mutate(slipInput);
    if (!res1.needsPayment) return;

    // Phase 2: user signs EIP-712 against the raw 402 requirements
    const signed = await requestPayment(res1.paymentRequired);

    // Phase 3: retry with signed authorization
    const res2 = await utils.client.tickets.submit.mutate({ ...slipInput, payment: signed });
    if (res2.needsPayment) throw new Error("Payment still required after signing — please try again.");
  }

  async function handleSubmit() {
    if (!selections.length || stakeNum <= 0) return;
    setError(null);
    setPlacing(true);
    try {
      // If wallet not yet connected, trigger Privy login and wait for signer registration
      if (!isConnected) {
        await connect();
        const addr = await waitForSigner(6000);
        if (!addr) {
          setError("Wallet connection timed out — please try again.");
          setPlacing(false);
          return;
        }
      }

      await submitSlip();

      await utils.tickets.invalidate();
      setPlaced(true);
      setTimeout(() => {
        setPlaced(false);
        onClear();
      }, 10000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to place bets");
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="flex h-full flex-col rounded-xl border border-white/10 bg-white/[0.03]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-white/50">
            Bet Slip
          </span>
          {selections.length > 0 && (
            <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-xs font-bold text-black">
              {selections.length}
            </span>
          )}
        </div>
        {selections.length > 0 && (
          <button
            onClick={onClear}
            className="text-xs text-white/30 transition-colors hover:text-white"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Picks list */}
      <div className="flex-1 overflow-y-auto">
        {selections.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
            <span className="text-2xl">🎯</span>
            <p className="text-sm text-white/30">
              Click any odds button to add a pick
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/5">
            {selections.map((s) => (
              <li key={s.event_id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-white/40">{s.sport_title}</p>
                    <p className="truncate text-sm font-semibold text-white">
                      {s.home_team} <span className="text-white/40">vs</span> {s.away_team}
                    </p>
                    <p className="mt-0.5 text-xs text-white/60">
                      <span className="text-white">{s.selection}</span>{" "}
                      <span className="font-mono text-emerald-400">@{s.odds.toFixed(2)}</span>
                    </p>
                  </div>
                  <button
                    onClick={() => onRemove(s.event_id)}
                    className="mt-0.5 shrink-0 text-white/20 transition-colors hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Footer — stake + action */}
      {selections.length > 0 && (
        <div className="border-t border-white/10 px-4 pt-4 pb-5 space-y-3">

          {/* Combined odds pill */}
          {selections.length > 1 && (
            <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.04] px-3 py-2">
              <span className="text-xs text-white/40">Combined odds</span>
              <span className="font-mono text-sm font-bold text-white">
                @{totalQuote.toFixed(2)}
              </span>
            </div>
          )}

          {/* Stake input + quick amounts */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-white/40">Stake</span>
              <div className="flex gap-1">
                {[5, 10, 25, 50].map((v) => (
                  <button
                    key={v}
                    onClick={() => setStake(String(v))}
                    className={`rounded-md px-2 py-0.5 text-xs transition-colors ${
                      stakeNum === v
                        ? "bg-emerald-500/25 text-emerald-300"
                        : "bg-white/[0.06] text-white/40 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-white/30">
                uUSDC
              </span>
              <input
                type="number"
                min="1"
                max="10000"
                step="1"
                value={stake}
                onChange={(e) => setStake(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pl-14 pr-3 text-sm font-mono text-white outline-none transition-colors focus:border-emerald-500/50 focus:bg-white/[0.07]"
                placeholder="0"
              />
            </div>
          </div>

          {/* Potential return */}
          <div className="flex items-center justify-between rounded-xl bg-emerald-950/40 border border-emerald-500/15 px-4 py-3">
            <div>
              <p className="text-xs text-emerald-400/60">Potential return</p>
              <p className="mt-0.5 font-mono text-xl font-bold text-emerald-400 leading-none">
                {totalPayout.toFixed(2)}
                <span className="ml-1 text-sm font-semibold text-emerald-400/70">uUSDC</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-white/25">Per bet</p>
              <p className="mt-0.5 font-mono text-sm text-white/40">
                ×{stakeNum > 0 ? stakeNum.toFixed(0) : "0"}
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </div>
          )}

          {placed && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/60 px-4 py-4 text-center space-y-1">
              <p className="text-2xl">🔥💸</p>
              <p className="text-sm font-bold text-emerald-400">
                {selections.length > 1
                  ? `${selections.length} bets immortalised on Celestia!`
                  : "Bet immortalised on Celestia!"}
              </p>
              <p className="text-xs text-white/40">
                Your money has been ceremonially shredded.
              </p>
              <p className="text-[10px] text-white/20 italic">
                May the odds be ever in your favour. They won&apos;t be.
              </p>
            </div>
          )}

          <button
            onClick={() => void handleSubmit()}
            disabled={stakeNum <= 0 || placing || isConnecting}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-black shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-40 hover:bg-emerald-400 hover:shadow-emerald-400/25 active:scale-[0.98]"
          >
            {isConnecting
              ? "Connecting wallet…"
              : placing
              ? "Placing…"
              : `Place Bet @${totalQuote.toFixed(2)}`}
          </button>

          <p className="text-center text-[10px] text-white/15 tracking-wide">
            Written on-chain via OnDB / Celestia
          </p>
        </div>
      )}
    </div>
  );
}
