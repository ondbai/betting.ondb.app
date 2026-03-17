'use client';

import { PrivyProvider as BasePrivyProvider } from '@privy-io/react-auth';

const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID;

export function PrivyProvider({ children }: { children: React.ReactNode }) {
  if (!PRIVY_APP_ID) {
    // No Privy app ID configured — render without wallet context.
    // Users can still browse events but cannot place bets.
    return <>{children}</>;
  }

  return (
    <BasePrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        loginMethods: ['email'],
        appearance: {
          theme: 'dark',
          accentColor: '#10b981', // emerald-500 — matches the app palette
        },
      }}
    >
      {children}
    </BasePrivyProvider>
  );
}
