import "~/styles/globals.css";

import { type Metadata } from "next";
import { Geist } from "next/font/google";

import { TRPCReactProvider } from "~/trpc/react";
import { PrivyProvider } from "~/providers/PrivyProvider";

export const metadata: Metadata = {
  title: "Money Shredder — Sports Betting on Celestia",
  description: "Live sports betting demo powered by OnDB / Celestia",
  icons: [{ rel: "icon", url: "/favicon.ico" }],
};

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable}`}>
      <body>
        <PrivyProvider>
          <TRPCReactProvider>{children}</TRPCReactProvider>
        </PrivyProvider>
      </body>
    </html>
  );
}
