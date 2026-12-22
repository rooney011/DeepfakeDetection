import { MobileShell } from "@/components/MobileShell";
import Link from "next/link";

export default function MobilePopupPage() {
  return (
    <MobileShell hideNav>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", padding: "56px 20px 48px", gap: "10px" }}>
        <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Incoming call</span>
        <span style={{ fontSize: "30px", fontWeight: 500 }}>Unknown number</span>
        <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Not in your contacts</span>

        <div
          className="g"
          style={{
            alignSelf: "stretch",
            marginTop: "36px",
            borderRadius: "22px",
            background: "rgba(255,255,255,.08)",
            border: "1px solid rgba(255,255,255,.22)",
            backdropFilter: "blur(26px) saturate(140%)",
            WebkitBackdropFilter: "blur(26px) saturate(140%)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,.16), 0 0 48px rgba(255,255,255,.08)",
            padding: "18px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <svg viewBox="0 0 120 120" aria-hidden="true" style={{ width: "22px", height: "22px", flex: "none" }}>
              <circle cx="60" cy="60" r="40" fill="none" stroke="#ffffff" strokeWidth="8" />
              <rect x="2" y="49" width="116" height="22" rx="11" fill="#FFC21A" stroke="#161617" strokeWidth="6" transform="rotate(-28 60 60)" />
            </svg>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>MORPHEUS</span>
          </div>
          <span style={{ fontSize: "20px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            Before you share anything
          </span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            Answer three quick questions to see whether this call looks like a scam. We cannot hear the call.
          </span>
          <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
            <Link
              className="cta"
              href="/m/caller"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "48px",
                padding: "0 20px",
                borderRadius: "999px",
                fontWeight: 500,
                fontSize: "14px",
                background: "#ffffff",
                color: "#070707",
                border: 0,
                boxShadow: "0 0 24px rgba(255,255,255,.3)",
                flex: 1.4,
              }}
            >
              Check this caller
            </Link>
            <button
              type="button"
              className="cta"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "48px",
                padding: "0 20px",
                borderRadius: "999px",
                fontWeight: 500,
                fontSize: "14px",
                background: "rgba(255,255,255,.06)",
                color: "#f4f4f5",
                border: "1px solid rgba(255,255,255,.22)",
                flex: 1,
              }}
            >
              Not now
            </button>
          </div>
        </div>

        <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignSelf: "stretch", padding: "0 36px" }}>
          <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", fontSize: "12px", color: "#9a9aa3" }}>
            <span
              aria-hidden="true"
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                border: "1px solid rgba(255,255,255,.25)",
                background: "rgba(255,255,255,.06)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#f4f4f5",
              }}
            >
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "24px", height: "24px" }}>
                <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />
              </svg>
            </span>
            Decline
          </span>
          <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", fontSize: "12px", color: "#9a9aa3" }}>
            <span
              aria-hidden="true"
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                border: "1px solid rgba(255,255,255,.25)",
                background: "rgba(255,255,255,.06)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#f4f4f5",
              }}
            >
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "24px", height: "24px" }}>
                <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />
              </svg>
            </span>
            Answer
          </span>
        </div>
      </div>
    </MobileShell>
  );
}
