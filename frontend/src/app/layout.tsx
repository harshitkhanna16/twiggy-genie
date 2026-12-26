import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Order food from any AI assistant, over MCP",
  description:
    "AI-powered Indian food delivery across 6 cities with remote Streamable HTTP MCP, strict dietary/allergen guardrails, and cryptographic order confirmations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#FAF8F5] text-[#1B1815] antialiased selection:bg-[#FC5A2B]/20 selection:text-[#1B1815]">
        {children}
      </body>
    </html>
  );
}
