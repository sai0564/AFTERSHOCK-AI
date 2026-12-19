import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AFTERSHOCK AI — Disruption Intelligence & Recovery Console",
  description:
    "Enterprise multi-agent disruption intelligence, operational memory, and human-gated recovery console.",
};

export const viewport: Viewport = {
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased selection:bg-[#d97724]/30 selection:text-[#f8fafc]">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
