import { MobileShell } from "@/components/MobileShell";
import Link from "next/link";

const mobileCard = {
  borderRadius: "18px",
  background: "rgba(255,255,255,.055)",
  border: "1px solid rgba(255,255,255,.13)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
  padding: "16px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "8px",
};

export default function MobileResultPage() {
  return (
    <MobileShell active="file">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <Link
            className="ib"
            href="/m"
            aria-label="Back"
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "rgba(255,255,255,.06)",
              border: "1px solid rgba(255,255,255,.12)",
              color: "#f4f4f5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flex: "none",
            }}
          >
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            Photo check
          </h1>
          <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
            Sample
          </span>
        </div>

        <div className="g" style={mobileCard}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answer</span>
          <span style={{ fontSize: "26px", fontWeight: 500, color: "#FFCB3D", letterSpacing: "-0.01em" }}>
            Likely manipulated
          </span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            Likelihood is 0.90 or more, and a second test agrees.
          </span>
        </div>

        <div className="g" style={mobileCard}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood</span>
              <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>0.94</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Started at 0.50</span>
            </div>
            <svg
              viewBox="0 0 150 56"
              role="img"
              aria-label="Likelihood rose from 0.50 to 0.94 after the photo test and stayed there"
              style={{ width: "130px", height: "48px", flex: "none" }}
            >
              <path d="M4 30H146" stroke="rgba(255,255,255,.12)" strokeDasharray="3 4" />
              <path d="M4 30H50L62 8H140V52H4z" fill="rgba(255,194,26,.14)" />
              <path d="M4 30H50L62 8H140" fill="none" stroke="#FFCB3D" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="140" cy="8" r="4" fill="#FFCB3D" />
            </svg>
          </div>
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Tests, all on this phone</span>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <span style={{ width: "24px", height: "24px", borderRadius: "50%", border: "1px solid rgba(255,255,255,.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px", flex: "none" }}>
              1
            </span>
            <span style={{ flex: 1, fontWeight: 500 }}>Quality check</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf", textAlign: "right" }}>Clear enough</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <span style={{ width: "24px", height: "24px", borderRadius: "50%", border: "1px solid rgba(255,255,255,.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px", flex: "none" }}>
              2
            </span>
            <span style={{ flex: 1, fontWeight: 500 }}>Photo test</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf", textAlign: "right" }}>0.96 AI-made</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 0" }}>
            <span style={{ width: "24px", height: "24px", borderRadius: "50%", border: "1px solid rgba(255,255,255,.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px", flex: "none" }}>
              3
            </span>
            <span style={{ flex: 1, fontWeight: 500 }}>Stability test</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf", textAlign: "right" }}>0.91, sign held</span>
          </div>
        </div>

        <div style={mobileCard}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step</span>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            Ask the sender for the original file
          </span>
        </div>

        <Link
          className="cta"
          href="/m/report"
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
          }}
        >
          Open the report
        </Link>
      </main>
    </MobileShell>
  );
}
