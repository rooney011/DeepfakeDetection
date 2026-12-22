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

export default function CheckPersonPage() {
  return (
    <WebsiteShell active="check-person">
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
            Check a person
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>On a live call, through our link</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {["Not built yet", "No results measured yet"].map((label) => (
            <span
              key={label}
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
              {label}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "2 1 460px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div
            style={{
              position: "relative",
              borderRadius: "20px",
              background: "rgba(255,255,255,.045)",
              border: "1px solid rgba(255,255,255,.12)",
              backdropFilter: "blur(22px) saturate(140%)",
              WebkitBackdropFilter: "blur(22px) saturate(140%)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
              aspectRatio: "16 / 10",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "24px",
              boxSizing: "border-box",
            }}
          >
            <div style={{ position: "relative", width: "38%", aspectRatio: "3 / 4", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
              <span aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, width: "34px", height: "34px", borderTop: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
              <span aria-hidden="true" style={{ position: "absolute", top: 0, right: 0, width: "34px", height: "34px", borderTop: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
              <span aria-hidden="true" style={{ position: "absolute", bottom: 0, left: 0, width: "34px", height: "34px", borderBottom: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
              <span aria-hidden="true" style={{ position: "absolute", bottom: 0, right: 0, width: "34px", height: "34px", borderBottom: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
              <span style={{ fontSize: "13px", color: "#c9c9cf", padding: "12px" }}>
                The other person&apos;s face is tracked here
              </span>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #6f6f78", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Step 1</span>
              <span style={{ fontWeight: 500 }}>Turn your head left and right</span>
            </div>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #6f6f78", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Step 2</span>
              <span style={{ fontWeight: 500 }}>Pass a hand across your face</span>
            </div>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #ffffff", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood after each step</span>
              <span style={{ fontWeight: 500 }}>No result yet</span>
            </div>
          </div>
        </div>

        <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Your link</span>
            <span style={{ fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "15px", overflowWrap: "anywhere" }}>
              [YOUR LINK]
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              Send it to the person you want to check. They open it in their browser.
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
              Copy link
            </button>
          </div>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Why a hand?
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              A face swap has to guess what is behind the hand, and it often breaks.
            </span>
          </div>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              If they will not open the link
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              That refusal is a warning. It is not proof.
            </span>
          </div>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              What this cannot do
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              It works only through this link. We cannot listen to normal phone calls or WhatsApp calls.
            </span>
          </div>
        </div>
      </div>
    </WebsiteShell>
  );
}
