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

const checkboxStyle = {
  width: "22px",
  height: "22px",
  margin: 0,
  accentColor: "#FFC21A",
  flex: "none" as const,
};

export default function MobileMorePage() {
  return (
    <MobileShell active="more">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <span aria-hidden="true" style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#FFC21A", boxShadow: "0 0 16px rgba(255,194,26,.8)", flex: "none" }} />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            More
          </h1>
        </div>

        <div style={{ ...mobileCard, gap: "2px", padding: "8px 16px" }}>
          <Link
            href="/checks"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              minHeight: "48px",
              padding: "4px 0",
              color: "#f4f4f5",
              borderBottom: "1px solid rgba(255,255,255,.08)",
            }}
          >
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 500 }}>Past checks</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answers and fingerprints only</span>
            </span>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px" }}>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
          <Link
            href="/models"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              minHeight: "48px",
              padding: "4px 0",
              color: "#f4f4f5",
              borderBottom: "1px solid rgba(255,255,255,.08)",
            }}
          >
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 500 }}>Models</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>What each one can and cannot do</span>
            </span>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px" }}>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
          <Link
            href="/help"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              minHeight: "48px",
              padding: "4px 0",
              color: "#f4f4f5",
            }}
          >
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 500 }}>Help</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>How to read an answer</span>
            </span>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px" }}>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Privacy</span>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <input id="m-server" type="checkbox" style={checkboxStyle} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-server" style={{ fontWeight: 500 }}>Send media to our server</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Off until you agree, for face and voice tests</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <input id="m-keep" type="checkbox" defaultChecked disabled style={checkboxStyle} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-keep" style={{ fontWeight: 500 }}>Never keep uploaded media</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Always on</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0" }}>
            <input id="m-popup" type="checkbox" disabled style={checkboxStyle} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-popup" style={{ fontWeight: 500 }}>Pop-up on unknown calls</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Android 10 or newer. Not built yet</span>
            </div>
          </div>
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Report</span>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0" }}>
            <input id="m-ai" type="checkbox" style={checkboxStyle} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-ai" style={{ fontWeight: 500 }}>Let AI reword the report</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>It never decides the answer</span>
            </div>
          </div>
        </div>

        <div style={mobileCard}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
            <span style={{ fontWeight: 500 }}>Language</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>English. Telugu and Hindi not started</span>
          </div>
        </div>
      </main>
    </MobileShell>
  );
}
