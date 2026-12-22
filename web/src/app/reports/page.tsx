import { WebsiteShell } from "@/components/WebsiteShell";

const glassCard = {
  borderRadius: "16px",
  background: "rgba(255,255,255,.045)",
  border: "1px solid rgba(255,255,255,.12)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
  padding: "18px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "10px",
};

const reportRows = [
  { label: "Answer", value: "Likely manipulated", color: "#FFCB3D" },
  { label: "Likelihood", value: "0.94", color: "#f4f4f5" },
  { label: "File", value: "forwarded_photo.jpg", color: "#f4f4f5" },
  { label: "Checked", value: "22 Dec 2026, 18:42 on this phone", color: "#f4f4f5" },
  { label: "Step 1", value: "Quality check: clear enough to test", color: "#f4f4f5" },
  { label: "Step 2", value: "Photo test: 0.96 chance of AI-made", color: "#f4f4f5" },
  { label: "Step 3", value: "Stability test: 0.91 after a small change, so the sign held", color: "#f4f4f5" },
  { label: "Next step", value: "Ask the sender for the original file", color: "#f4f4f5" },
];

export default function ReportsPage() {
  return (
    <WebsiteShell active="reports" topNotice="Sample report shown.">
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
          <span
            aria-hidden="true"
            style={{
              width: "12px",
              height: "12px",
              borderRadius: "50%",
              background: "#FFC21A",
              boxShadow: "0 0 16px rgba(255,194,26,.8)",
            }}
          />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>
            Reports
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>One report per check</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <span
            className="chip"
            style={{
              padding: "8px 16px",
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,.14)",
              background: "rgba(255,255,255,.05)",
              backdropFilter: "blur(14px)",
              WebkitBackdropFilter: "blur(14px)",
              fontSize: "13px",
            }}
          >
            Sample
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "2 1 480px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...glassCard, gap: 0, padding: "22px 24px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
              <span style={{ fontSize: "20px", fontWeight: 500 }}>Authenticity report</span>
              <span style={{ padding: "5px 12px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "12px" }}>
                Sample
              </span>
            </div>
            {reportRows.map((row) => (
              <div
                key={row.label}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px 24px",
                  padding: "14px 0",
                  borderBottom: "1px solid rgba(255,255,255,.07)",
                }}
              >
                <span style={{ flex: "0 0 150px", fontSize: "12px", color: "#9a9aa3" }}>{row.label}</span>
                <span style={{ flex: "1 1 260px", color: row.color, fontWeight: 500, overflowWrap: "anywhere" }}>
                  {row.value}
                </span>
              </div>
            ))}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <span style={{ flex: "0 0 150px", fontSize: "12px", color: "#9a9aa3" }}>Fingerprint (SHA-256)</span>
              <span
                style={{
                  flex: "1 1 260px",
                  color: "#f4f4f5",
                  fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace",
                  fontSize: "13px",
                  overflowWrap: "anywhere",
                }}
              >
                9f2c41d8…b07e3a15
              </span>
            </div>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              This is a first assessment, not legal proof. The fingerprint shows whether the file changed.
            </span>
          </div>
        </div>

        <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Save or share
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              The PDF holds the same facts as this page.
            </span>
            <button
              type="button"
              className="cta"
              style={{
                alignSelf: "flex-start",
                padding: "12px 18px",
                borderRadius: "999px",
                fontWeight: 500,
                fontSize: "13px",
                minHeight: "20px",
                background: "#ffffff",
                color: "#070707",
                border: 0,
              }}
            >
              Download PDF
            </button>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Language
            </span>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <input id="en" name="lang" type="radio" defaultChecked style={{ width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" }} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <label htmlFor="en" style={{ fontWeight: 500 }}>English</label>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Ready</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <input id="te" name="lang" type="radio" disabled style={{ width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" }} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <label htmlFor="te" style={{ fontWeight: 500 }}>Telugu</label>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Not started</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <input id="hi" name="lang" type="radio" disabled style={{ width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" }} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <label htmlFor="hi" style={{ fontWeight: 500 }}>Hindi</label>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Not started</span>
              </div>
            </div>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              How the words are written
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              AI may reword the finished facts. It never decides the answer. If it fails, a fixed template writes the same report.
            </span>
          </div>
        </div>
      </div>
    </WebsiteShell>
  );
}
