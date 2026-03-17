/**
 * Client-side x402 payment gate — module-level pub/sub.
 *
 * Flow:
 *   1. BetSlip calls requestPayment(paymentRequired) when server returns needsPayment: true
 *   2. PaymentGateDialog subscribes, renders the confirmation UI
 *   3. User signs EIP-712 TransferWithAuthorization via their Privy wallet
 *   4. Dialog calls resolvePayment({ signature, authorization, network })
 *   5. BetSlip retries the mutation; server replays db.store() with a callback that
 *      immediately returns the signed result — the SDK builds X-PAYMENT and retries.
 */

import type { X402PaymentRequiredResponse } from "@onchaindb/sdk";

/** Signed EIP-712 authorization returned to server for Phase 3. */
export interface PaymentResolution {
  signature:     string;
  authorization: {
    from:        string;
    to:          string;
    value:       string;
    validAfter:  string;
    validBefore: string;
    nonce:       string;
  };
  network: string;
}

interface PendingPayment {
  paymentRequired: X402PaymentRequiredResponse;
  resolve: (result: PaymentResolution) => void;
  reject:  (err: Error) => void;
}

type Listener = (pending: PendingPayment | null) => void;

let current: PendingPayment | null = null;
const listeners = new Set<Listener>();

function emit(): void {
  listeners.forEach((l) => l(current));
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  listener(current); // fire immediately so freshly mounted component gets current state
  return () => listeners.delete(listener);
}

/** Called by BetSlip. Blocks until the user confirms or cancels. */
export function requestPayment(paymentRequired: X402PaymentRequiredResponse): Promise<PaymentResolution> {
  return new Promise<PaymentResolution>((resolve, reject) => {
    current = { paymentRequired, resolve, reject };
    emit();
  });
}

/** Called by PaymentGateDialog after the user confirms and signing succeeds. */
export function resolvePayment(result: PaymentResolution): void {
  if (!current) return;
  const p = current;
  current = null;
  emit();
  p.resolve(result);
}

/** Called by PaymentGateDialog when the user cancels or signing fails. */
export function rejectPayment(err: Error): void {
  if (!current) return;
  const p = current;
  current = null;
  emit();
  p.reject(err);
}
