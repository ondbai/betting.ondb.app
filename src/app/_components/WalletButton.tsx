'use client';

import { usePrivyWallet } from '~/hooks/usePrivyWallet';

/** Truncate 0x address for display: 0x1234…5678 */
function shortAddress(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function WalletButton() {
  const { isConnected, address, isConnecting, isPrivyReady, connect, disconnect, error } =
    usePrivyWallet();

  if (!isPrivyReady) {
    return (
      <div className="h-9 w-28 animate-pulse rounded-lg bg-white/10" />
    );
  }

  if (isConnected && address) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="font-mono text-sm text-emerald-300">{shortAddress(address)}</span>
        </div>
        <button
          onClick={() => void disconnect()}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-white/40 transition-colors hover:border-white/20 hover:text-white"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={() => void connect()}
        disabled={isConnecting}
        className="rounded-lg bg-emerald-500 px-4 py-1.5 text-sm font-semibold text-black transition-opacity disabled:opacity-50 hover:bg-emerald-400"
      >
        {isConnecting ? 'Connecting…' : 'Connect Wallet'}
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
