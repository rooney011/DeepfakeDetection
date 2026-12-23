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

// A phone that opens a website page goes to the matching phone screen, before anything is drawn. It runs in the page
// (not on the server) so it also works from the copy kept for airplane mode. "Request desktop site" on the phone
// makes the screen wide, so the website stays reachable that way. The call pop-up's /caller page is shared: not moved.
const PHONE_SCREENS = {
  "/": "/m",
  "/check-file": "/m/file",
  "/check-person": "/m/person",
  "/check-caller": "/m/caller",
  "/check-said": "/m/said",
  "/reports": "/m/report",
  "/settings": "/m/more",
};
const toPhoneScreen = `(function(){try{var m=${JSON.stringify(PHONE_SCREENS)};var p=location.pathname.replace(/\\/+$/,"")||"/";var to=m[p];if(to&&matchMedia("(pointer: coarse) and (max-width: 820px)").matches)location.replace(to+location.search+location.hash);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: toPhoneScreen }} />
      </head>
      <body style={{ fontFamily: "var(--font-geist), 'Geist', system-ui, sans-serif" }}>
        {children}
        {/* Airplane mode: the service worker runs in production builds only; in next dev it is removed. */}
        <OfflineSupport enabled={process.env.NODE_ENV === "production"} />
      </body>
    </html>
  );
}
