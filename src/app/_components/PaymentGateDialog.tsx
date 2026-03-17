"use client";

import { useEffect, useState } from "react";
import { useWallets } from "@privy-io/react-auth";
import type { X402PaymentRequiredResponse, X402PaymentRequirement } from "@onchaindb/sdk";
import {
  subscribe,
  resolvePayment,
  rejectPayment,
} from "~/lib/payment-gate";

function formatAmount(option: X402PaymentRequirement): string {
  const value = parseInt(option.maxAmountRequired, 10) / Math.pow(10, option.tokenDecimals);
  return value % 1 === 0 ? value.toString() : value.toFixed(option.tokenDecimals).replace(/\.?0+$/, "");
}

function getChainId(network: string): number {
  if (network === "base-sepolia") return 84532;
  if (network === "base") return 8453;
  return 8453;
}

function pickEvmOption(accepts: X402PaymentRequirement[]): X402PaymentRequirement | undefined {
  return (
    accepts.find((o) => o.extra?.chainType === "evm" || o.network.startsWith("base")) ??
    accepts[0]
  );
}

export function PaymentGateDialog() {
  const { wallets } = useWallets();
  const [paymentRequired, setPaymentRequired] = useState<X402PaymentRequiredResponse | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError]           = useState<string | null>(null);

  useEffect(() => {
    return subscribe((pending) => {
      setPaymentRequired(pending?.paymentRequired ?? null);
      setConfirming(false);
      setError(null);
    });
  }, []);

  const handleConfirm = async () => {
    if (!paymentRequired) return;
    setConfirming(true);
    setError(null);

    try {
      const evmOption = pickEvmOption(paymentRequired.accepts);
      if (!evmOption) throw new Error("No EVM payment option available.");

      const activeWallet =
        wallets.find((w) => w.walletClientType === "privy") ?? wallets[0];
      if (!activeWallet) throw new Error("No wallet available. Please connect your wallet.");

      const address = activeWallet.address;
      const now     = Math.floor(Date.now() / 1000);

      const nonceBytes = new Uint8Array(32);
      crypto.getRandomValues(nonceBytes);
      const nonce =
        "0x" +
        Array.from(nonceBytes)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");

      const authorization = {
        from:        address,
        to:          evmOption.payTo,
        value:       evmOption.maxAmountRequired,
        validAfter:  String(now - 60),
        validBefore: String(now + 900),
        nonce,
      };

      const chainId = evmOption.extra?.chainId ?? getChainId(evmOption.network);

      const domain = {
        name:              evmOption.tokenName,
        version:           evmOption.tokenVersion,
        chainId,
        verifyingContract: evmOption.asset as `0x${string}`,
      };

      const types = {
        TransferWithAuthorization: [
          { name: "from",        type: "address" },
          { name: "to",          type: "address" },
          { name: "value",       type: "uint256" },
          { name: "validAfter",  type: "uint256" },
          { name: "validBefore", type: "uint256" },
          { name: "nonce",       type: "bytes32" },
        ],
      };

      const provider  = await activeWallet.getEthereumProvider();
      const signature = (await provider.request({
        method: "eth_signTypedData_v4",
        params: [
          address,
          JSON.stringify({
            types,
            domain,
            primaryType: "TransferWithAuthorization",
            message:     authorization,
          }),
        ],
      })) as string;

      resolvePayment({
        signature:     signature.toLowerCase(),
        authorization,
        network:       evmOption.network,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed. Please try again.");
      setConfirming(false);
    }
  };

  const handleCancel = () => {
    rejectPayment(new Error("Payment cancelled by user"));
  };

  if (!paymentRequired) return null;

  const displayOption = pickEvmOption(paymentRequired.accepts);
  if (!displayOption) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-sm mx-4 rounded-2xl border border-white/10 bg-[#0d1710] shadow-2xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="text-sm font-semibold text-white">Confirm payment</h2>
          <p className="mt-0.5 text-xs text-white/40">
            Review the cost before your wallet is charged.
          </p>
        </div>

        <div className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </div>
          )}

          {/* Amount card */}
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15">
                <span className="text-sm">💳</span>
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Payment required</p>
                <p className="mt-0.5 text-xs text-white/40 leading-relaxed">
                  {displayOption.description || "This operation requires an on-chain payment."}
                </p>
              </div>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold tabular-nums text-white">
                {formatAmount(displayOption)}
              </span>
              <span className="text-base font-semibold text-white/50">
                {displayOption.tokenSymbol}
              </span>
            </div>

            <div className="border-t border-white/[0.07] pt-2 space-y-0.5 text-[10px] text-white/30 font-mono">
              <p>Paid on-chain · {displayOption.network}</p>
              <p className="truncate">→ {displayOption.payTo}</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2">
            <button
              disabled={confirming}
              onClick={handleCancel}
              className="flex-1 rounded-lg border border-white/10 py-2 text-sm text-white/50 transition-colors disabled:opacity-40 hover:border-white/20 hover:text-white"
            >
              Cancel
            </button>
            <button
              disabled={confirming}
              onClick={() => void handleConfirm()}
              className="flex-1 rounded-lg bg-emerald-500 py-2 text-sm font-semibold text-black transition-opacity disabled:opacity-50 hover:bg-emerald-400"
            >
              {confirming ? "Signing…" : "Confirm & pay"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
