import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { OfflineSupport } from "@/lib/offline";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "MORPHEUS — Deepfake detection dashboard",
  description: "Authenticity verification for photos, voice notes, short videos, live calls, and callers.",
  // Installable as an app (CLAUDE.md section 6). web/public/manifest.webmanifest opens on the phone screens.
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "MORPHEUS", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The page may draw under the notch and the gesture bar; the phone shell pads itself with the safe-area insets.
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body style={{ fontFamily: "var(--font-geist), 'Geist', system-ui, sans-serif" }}>
        {children}
        {/* Airplane mode: the service worker runs in production builds only; in next dev it is removed. */}
        <OfflineSupport enabled={process.env.NODE_ENV === "production"} />
      </body>
    </html>
  );
}
