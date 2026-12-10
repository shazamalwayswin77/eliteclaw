import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-serif",
});

export const metadata: Metadata = {
  title: "BriefReady — Evidence-Backed Requirement Verification",
  description:
    "Turn a rough project idea into a quote-verified brief, deliverables checklist, and prioritized client questions before development starts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sourceSerif.variable}`}
    >
      <head>
        <link rel="dns-prefetch" href="https://claw-vm.tail17a078.ts.net" />
        <link
          rel="preconnect"
          href="https://claw-vm.tail17a078.ts.net"
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-screen bg-[#F7F6F2] text-[#141413]">
        {children}
      </body>
    </html>
  );
}
