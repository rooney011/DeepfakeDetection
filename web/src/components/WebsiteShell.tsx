import Link from "next/link";
import type { ReactNode } from "react";

export type WebsiteNavKey =
  | "dashboard"
  | "check-file"
  | "check-person"
  | "check-caller"
  | "checks"
  | "reports"
  | "models"
  | "help"
  | "settings";

const activeNavStyle = {
  color: "#ffffff",
  background: "linear-gradient(180deg, rgba(255,255,255,.13), rgba(255,255,255,.04))",
  border: "1px solid rgba(255,255,255,.14)",
  boxShadow: "0 0 24px rgba(255,255,255,.08), inset 0 1px 0 rgba(255,255,255,.12)",
  borderRadius: "999px",
} as const;

export function WebsiteShell({
  active,
  topNotice,
  children,
}: {
  active: WebsiteNavKey;
  topNotice?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        overflow: "hidden",
        background: "#000000",
        color: "#f4f4f5",
        fontFamily: "var(--font-geist), 'Geist', system-ui, sans-serif",
        fontSize: "14px",
        lineHeight: 1.45,
      }}
    >
      <nav
        className="nav"
        aria-label="Main"
        style={{
          flex: "0 0 256px",
          width: "256px",
          height: "100vh",
          overflowY: "auto",
          overscrollBehavior: "contain",
          zIndex: 40,
          boxSizing: "border-box",
          padding: "20px 16px",
          borderRight: "1px solid rgba(255,255,255,.1)",
          background: "rgba(10,10,11,.88)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "0 8px" }}>
          <div
            aria-hidden="true"
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "12px",
              background: "linear-gradient(145deg, #2a2a2d, #101011)",
              border: "1px solid rgba(255,255,255,.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true" style={{ width: "26px", height: "26px", flex: "none" }}>
              <circle cx="60" cy="60" r="40" fill="none" stroke="#ffffff" strokeWidth="8" />
              <rect
                x="2"
                y="49"
                width="116"
                height="22"
                rx="11"
                fill="#FFC21A"
                stroke="#1a1a1c"
                strokeWidth="6"
                transform="rotate(-28 60 60)"
              />
            </svg>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "16px", fontWeight: 600 }}>MORPHEUS</span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Heart Pirates</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3", padding: "0 14px 8px" }}>Overview</span>
          <Link href="/" aria-current={active === "dashboard" ? "page" : undefined} style={active === "dashboard" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />
            </svg>
            Dashboard
          </Link>
          <Link href="/check-file" aria-current={active === "check-file" ? "page" : undefined} style={active === "check-file" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4" />
            </svg>
            Check a file
          </Link>
          <Link href="/check-person" aria-current={active === "check-person" ? "page" : undefined} style={active === "check-person" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
            </svg>
            Check a person
          </Link>
          <Link href="/check-caller" aria-current={active === "check-caller" ? "page" : undefined} style={active === "check-caller" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />
            </svg>
            Check a caller
          </Link>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3", padding: "0 14px 8px" }}>Records</span>
          <Link href="/checks" aria-current={active === "checks" ? "page" : undefined} style={active === "checks" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h10" />
            </svg>
            Checks
          </Link>
          <Link href="/reports" aria-current={active === "reports" ? "page" : undefined} style={active === "reports" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 3h10a1 1 0 0 1 1 1v17l-6-3-6 3V4a1 1 0 0 1 1-1z" />
            </svg>
            Reports
          </Link>
          {/* There is no /models page: what each model can and cannot do is on the help page. */}
          <Link href="/help#models" aria-current={active === "models" ? "page" : undefined} style={active === "models" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 18l5-6 4 3 7-9" />
            </svg>
            Models
          </Link>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "auto" }}>
          <Link href="/help" aria-current={active === "help" ? "page" : undefined} style={active === "help" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01" />
            </svg>
            Help
          </Link>
          <Link href="/settings" aria-current={active === "settings" ? "page" : undefined} style={active === "settings" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
            </svg>
            Settings
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "16px 8px 0", marginTop: "12px", borderTop: "1px solid rgba(255,255,255,.07)" }}>
            <div
              aria-hidden="true"
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                background: "#1c1c1f",
                border: "1px solid rgba(255,255,255,.12)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              C
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 500 }}>Charan</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Build lead</span>
            </div>
          </div>
        </div>
      </nav>

      <main
        id="top"
        style={{
          flex: 1,
          minWidth: 0,
          height: "100vh",
          overflowY: "auto",
          overscrollBehavior: "contain",
          boxSizing: "border-box",
          padding: "20px 28px 40px",
          display: "flex",
          flexDirection: "column",
          gap: "28px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              flex: "1 1 260px",
              maxWidth: "380px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "0 14px",
              height: "44px",
              boxSizing: "border-box",
              borderRadius: "12px",
              background: "rgba(255,255,255,.05)",
              border: "1px solid rgba(255,255,255,.12)",
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
              color: "#9a9aa3",
            }}
          >
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4 4" />
            </svg>
            <input
              id="search"
              type="search"
              aria-label="Search by file fingerprint"
              placeholder="Search by file fingerprint"
              style={{
                flex: 1,
                minWidth: 0,
                background: "transparent",
                border: 0,
                color: "#f4f4f5",
                font: "inherit",
                height: "40px",
              }}
            />
          </div>
          {topNotice ? (
            <span
              style={{
                marginLeft: "auto",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 14px",
                borderRadius: "999px",
                border: "1px dashed rgba(255,201,64,.55)",
                color: "#FFC940",
                fontSize: "13px",
              }}
            >
              {topNotice}
            </span>
          ) : (
            <span style={{ marginLeft: "auto" }} />
          )}
          <button
            className="ib"
            type="button"
            aria-label="Alerts"
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "rgba(255,255,255,.06)",
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
              border: "1px solid rgba(255,255,255,.12)",
              color: "#f4f4f5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />
            </svg>
          </button>
        </div>

        {children}
      </main>
    </div>
  );
}
