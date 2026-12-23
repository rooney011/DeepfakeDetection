import Link from "next/link";
import type { ReactNode } from "react";
import { FullScreen } from "@/lib/fullScreen";

export type MobileNavKey = "home" | "file" | "person" | "caller" | "more";

const activeChipStyle = {
  flex: 1,
  minHeight: "52px",
  display: "flex",
  flexDirection: "column" as const,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  gap: "3px",
  borderRadius: "999px",
  fontSize: "11px",
  color: "#ffffff",
  background: "rgba(255,255,255,.16)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.2), 0 0 20px rgba(255,255,255,.1)",
};

const inactiveChipStyle = {
  flex: 1,
  minHeight: "52px",
  display: "flex",
  flexDirection: "column" as const,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  gap: "3px",
  borderRadius: "999px",
  fontSize: "11px",
  color: "#9a9aa3",
};

export function MobileShell({
  active,
  hideNav = false,
  children,
}: {
  active?: MobileNavKey;
  hideNav?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="mfill"
      style={{
        background: "#000000",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
      }}
    >
      <div
        className="mfill"
        style={{
          width: "100%",
          // Wide enough for any phone, so the screen is used edge to edge; a desktop window still shows a column.
          maxWidth: "480px",
          boxSizing: "border-box",
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: hideNav ? "env(safe-area-inset-bottom)" : "calc(96px + env(safe-area-inset-bottom))",
          background: "#000000",
          color: "#f4f4f5",
          fontFamily: "var(--font-geist), 'Geist', system-ui, sans-serif",
          fontSize: "14px",
          lineHeight: 1.4,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <FullScreen />
        {children}

        {!hideNav && (
          <nav
            aria-label="Main"
            style={{
              position: "fixed",
              bottom: "calc(16px + env(safe-area-inset-bottom))",
              left: "50%",
              transform: "translateX(-50%)",
              width: "calc(100% - 32px)",
              maxWidth: "448px",
              zIndex: 50,
              boxSizing: "border-box",
              display: "flex",
              gap: "2px",
              padding: "6px",
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,.16)",
              background: "rgba(18,18,20,.82)",
              backdropFilter: "blur(28px) saturate(150%)",
              WebkitBackdropFilter: "blur(28px) saturate(150%)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.14), 0 14px 36px rgba(0,0,0,.6)",
            }}
          >
            <Link
              className="chip"
              href="/m"
              aria-current={active === "home" ? "page" : undefined}
              style={active === "home" ? activeChipStyle : inactiveChipStyle}
            >
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
                <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />
              </svg>
              Home
            </Link>
            <Link
              className="chip"
              href="/m/file"
              aria-current={active === "file" ? "page" : undefined}
              style={active === "file" ? activeChipStyle : inactiveChipStyle}
            >
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
                <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4" />
              </svg>
              File
            </Link>
            <Link
              className="chip"
              href="/m/person"
              aria-current={active === "person" ? "page" : undefined}
              style={active === "person" ? activeChipStyle : inactiveChipStyle}
            >
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
              </svg>
              Person
            </Link>
            <Link
              className="chip"
              href="/m/caller"
              aria-current={active === "caller" ? "page" : undefined}
              style={active === "caller" ? activeChipStyle : inactiveChipStyle}
            >
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
                <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />
              </svg>
              Caller
            </Link>
            <Link
              className="chip"
              href="/m/more"
              aria-current={active === "more" ? "page" : undefined}
              style={active === "more" ? activeChipStyle : inactiveChipStyle}
            >
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
                <circle cx="12" cy="12" r="3" />
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
              </svg>
              More
            </Link>
          </nav>
        )}
      </div>
    </div>
  );
}
