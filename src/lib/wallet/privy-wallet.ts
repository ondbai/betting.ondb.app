/**
 * PrivyWallet singleton — manages connection state and message signing.
 * Follows the same pattern as the public-dashboard wallet implementation.
 */

import { registerPrivySigner, clearPrivySigner, signRequest } from '../auth/request-signer';

export { registerPrivySigner, clearPrivySigner };

export interface WalletState {
  isConnected: boolean;
  address: string | null;
  isConnecting: boolean;
  error: string | null;
}

export class PrivyWallet {
  private static instance: PrivyWallet;

  private state: WalletState = {
    isConnected: false,
    address: null,
    isConnecting: false,
    error: null,
  };

  private listeners: ((state: WalletState) => void)[] = [];

  private constructor() {}

  static getInstance(): PrivyWallet {
    if (!PrivyWallet.instance) {
      PrivyWallet.instance = new PrivyWallet();
    }
    return PrivyWallet.instance;
  }

  subscribe(listener: (state: WalletState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach((l) => l(this.state));
  }

  updateState(updates: Partial<WalletState>) {
    this.state = { ...this.state, ...updates };
    this.notifyListeners();
  }

  getState(): WalletState {
    return { ...this.state };
  }

  /**
   * Sign an EIP-191 message via the registered Privy embedded wallet.
   * Returns a signed header set suitable for attaching to API requests.
   */
  async sign(endpoint: string, body: string | null): Promise<Record<string, string>> {
    if (!this.state.address) throw new Error('Wallet not connected');
    return signRequest(this.state.address, endpoint, body);
  }
}

export const privyWallet = PrivyWallet.getInstance();
