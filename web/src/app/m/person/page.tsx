import { MobileShell } from "@/components/MobileShell";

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

export default function MobilePersonPage() {
  return (
    <MobileShell active="person">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <span aria-hidden="true" style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#FFC21A", boxShadow: "0 0 16px rgba(255,194,26,.8)", flex: "none" }} />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            Check a person
          </h1>
          <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #9a9aa3", color: "#9a9aa3", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
            Not built yet
          </span>
        </div>

        <div
          style={{
            position: "relative",
            borderRadius: "20px",
            background: "rgba(255,255,255,.055)",
            border: "1px solid rgba(255,255,255,.13)",
            backdropFilter: "blur(22px) saturate(140%)",
            WebkitBackdropFilter: "blur(22px) saturate(140%)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
            height: "220px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ position: "relative", width: "130px", height: "170px", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
            <span aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, width: "28px", height: "28px", borderTop: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
            <span aria-hidden="true" style={{ position: "absolute", top: 0, right: 0, width: "28px", height: "28px", borderTop: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
            <span aria-hidden="true" style={{ position: "absolute", bottom: 0, left: 0, width: "28px", height: "28px", borderBottom: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
            <span aria-hidden="true" style={{ position: "absolute", bottom: 0, right: 0, width: "28px", height: "28px", borderBottom: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
            <span style={{ fontSize: "12px", color: "#c9c9cf", padding: "10px" }}>Their face is tracked here</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <div className="s" style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px", borderTop: "3px solid #6f6f78", paddingTop: "10px" }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Step 1</span>
            <span style={{ fontWeight: 500, fontSize: "13px" }}>Turn head left and right</span>
          </div>
          <div className="s" style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px", borderTop: "3px solid #6f6f78", paddingTop: "10px" }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Step 2</span>
            <span style={{ fontWeight: 500, fontSize: "13px" }}>Hand across the face</span>
          </div>
          <div className="s" style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px", borderTop: "3px solid #ffffff", paddingTop: "10px" }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood</span>
            <span style={{ fontWeight: 500, fontSize: "13px" }}>No result yet</span>
          </div>
        </div>

        <div style={mobileCard}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Your link</span>
          <span style={{ fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "15px" }}>
            [YOUR LINK]
          </span>
          <div style={{ display: "flex", gap: "10px" }}>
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
                background: "#ffffff",
                color: "#070707",
                border: 0,
                flex: 1,
              }}
            >
              Copy link
            </button>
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
              Share
            </button>
          </div>
        </div>

        <div style={mobileCard}>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            A face swap has to guess what is behind the hand, and it often breaks. This works only through our link, not on normal or WhatsApp calls.
          </span>
        </div>
      </main>
    </MobileShell>
  );
}
