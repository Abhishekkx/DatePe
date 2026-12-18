import type { Metadata, Viewport } from "next";
import { Anek_Latin, Kalam } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

// Both families come from Indian type foundries: Ek Type and Indian Type Foundry.
const anek = Anek_Latin({ subsets: ["latin"], axes: ["wdth"], variable: "--font-anek", display: "swap" });
const kalam = Kalam({ subsets: ["latin"], weight: "700", variable: "--font-kalam", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Photo check | DatePe", template: "%s | DatePe" },
  description:
    "Find out if a photo suits your dating profile. Get a rating out of 10, the reasons behind it, and what to change.",
};

export const viewport: Viewport = { themeColor: "#a9d6ee" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${anek.variable} ${kalam.variable}`}>
      <body>
        <header className="site-header">
          <Link href="/" className="wordmark">
            DatePe <span>Photo check</span>
          </Link>
          <Link href="/scoring">How scoring works</Link>
        </header>
        {children}
      </body>
    </html>
  );
}
