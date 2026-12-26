import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Order food from any AI assistant, over MCP",
  description:
    "AI-powered Indian food delivery across 6 cities with remote Streamable HTTP MCP, strict dietary & allergen guardrails, and cryptographic order confirmations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500;600&family=Geist:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#08070B] text-[#F8F5F0] antialiased selection:bg-[#FF642E]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
