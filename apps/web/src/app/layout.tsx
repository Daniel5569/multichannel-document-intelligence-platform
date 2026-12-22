import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Multichannel Document Intelligence Platform",
  description: "Text extraction pipeline demo: queue, five claim fields, PostgreSQL. No AI, no OCR."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
