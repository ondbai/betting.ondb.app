'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePrivy, useWallets, useCreateWallet } from '@privy-io/react-auth';
import {
  privyWallet,
  registerPrivySigner,
  clearPrivySigner,
  type WalletState,
} from '~/lib/wallet/privy-wallet';

export function usePrivyWallet() {
  const { ready, authenticated, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const { createWallet } = useCreateWallet();
  const [state, setState] = useState<WalletState>(privyWallet.getState());

  // Keep component state in sync with the singleton
  useEffect(() => {
    const unsubscribe = privyWallet.subscribe(setState);
    return unsubscribe;
  }, []);

  // Sync Privy auth → singleton + register EIP-191 signer
  useEffect(() => {
    if (!ready) return;

    const embeddedWallet =
      wallets.find((w) => w.walletClientType === 'privy') ?? wallets[0];

    if (authenticated && embeddedWallet) {
      const signFn = async (message: string): Promise<string> => {
        const provider = await embeddedWallet.getEthereumProvider();
        const sig = await provider.request({
          method: 'personal_sign',
          params: [message, embeddedWallet.address],
        });
        return sig as string;
      };

      registerPrivySigner(embeddedWallet.address, signFn);

      privyWallet.updateState({
        isConnected: true,
        address: embeddedWallet.address,
        isConnecting: false,
        error: null,
      });
    } else if (authenticated && wallets.length === 0) {
      // Authenticated but no wallet yet — request embedded wallet creation
      createWallet().catch(() => {
        // If creation fails (e.g. already has one), useWallets will still populate
      });
    } else if (ready && !authenticated) {
      clearPrivySigner();
      privyWallet.updateState({
        isConnected: false,
        address: null,
        isConnecting: false,
        error: null,
      });
    }
  }, [ready, authenticated, wallets.length]);

  const connect = useCallback(async () => {
    try {
      privyWallet.updateState({ isConnecting: true, error: null });
      await login();
    } catch (error) {
      privyWallet.updateState({
        isConnecting: false,
        error: error instanceof Error ? error.message : 'Failed to connect',
      });
      throw error;
    }
  }, [login]);

  const disconnect = useCallback(async () => {
    try {
      await logout();
      clearPrivySigner();
      privyWallet.updateState({
        isConnected: false,
        address: null,
        isConnecting: false,
        error: null,
      });
    } catch (error) {
      console.error('Failed to disconnect:', error);
      throw error;
    }
  }, [logout]);

  return {
    ...state,
    isPrivyReady: ready,
    connect,
    disconnect,
  };
}
