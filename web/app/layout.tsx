import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DeepfakeDetection (Dev)",
  description: "Plain test harness while DESIGN.md is pending.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
