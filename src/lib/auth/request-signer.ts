/**
 * Module-level Privy signer registry.
 *
 * The usePrivyWallet hook registers the signer when the user connects.
 * Anything that needs to sign a request (or just read the current address)
 * imports from here — no React context required.
 */

let _address: string | null = null;
let _signFn: ((message: string) => Promise<string>) | null = null;

export function registerPrivySigner(
  address: string,
  signFn: (message: string) => Promise<string>
): void {
  _address = address;
  _signFn = signFn;
}

export function clearPrivySigner(): void {
  _address = null;
  _signFn = null;
}

export function getRegisteredAddress(): string | null {
  return _address;
}

/**
 * Wait until the Privy signer is registered.
 * Handles the race condition where data fetches fire before
 * usePrivyWallet's effect has run and registered the signer.
 */
export function waitForSigner(timeoutMs = 4000): Promise<string | null> {
  if (_address) return Promise.resolve(_address);

  return new Promise((resolve) => {
    const start = Date.now();
    const interval = setInterval(() => {
      if (_address) {
        clearInterval(interval);
        resolve(_address);
      } else if (Date.now() - start >= timeoutMs) {
        clearInterval(interval);
        resolve(null);
      }
    }, 50);
  });
}

export interface SignedRequestHeaders extends Record<string, string> {
  'x-wallet-address': string;
  'x-timestamp': string;
  'x-signature': string;
}

/** Sign a request payload with the registered Privy signer */
export async function signRequest(
  address: string,
  endpoint: string,
  body: string | null
): Promise<SignedRequestHeaders> {
  if (!_signFn) {
    throw new Error('Wallet not connected — no signer registered');
  }

  const timestamp = Date.now().toString();

  let bodyHash = '';
  if (body) {
    const encoder = new TextEncoder();
    const data = encoder.encode(body);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    bodyHash = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  const message = `${address}${timestamp}${endpoint}${bodyHash}`;
  const signature = await _signFn(message);

  return {
    'x-wallet-address': address,
    'x-timestamp': timestamp,
    'x-signature': signature,
  };
}
