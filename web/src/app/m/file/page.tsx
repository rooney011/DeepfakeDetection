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

export default function MobileFilePage() {
  return (
    <MobileShell active="file">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <span aria-hidden="true" style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#FFC21A", boxShadow: "0 0 16px rgba(255,194,26,.8)", flex: "none" }} />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            Check a file
          </h1>
        </div>

        <div
          className="g"
          style={{
            borderRadius: "20px",
            border: "1.5px dashed rgba(255,255,255,.32)",
            background: "rgba(255,255,255,.04)",
            padding: "24px 18px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            textAlign: "center",
          }}
        >
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "30px", height: "30px" }}>
            <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
          </svg>
          <span style={{ fontSize: "18px", fontWeight: 500 }}>Choose a photo, voice note or short video</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            A photo is tested on this phone. Nothing is uploaded and the file is not kept.
          </span>
          <div style={{ display: "flex", gap: "10px", alignSelf: "stretch", marginTop: "4px" }}>
            <Link
              className="cta"
              href="/m/result"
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
              Choose a file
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
              Take a photo
            </button>
          </div>
        </div>

        <div style={mobileCard}>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: 0 }}>
            <input id="m-consent" type="checkbox" style={{ width: "22px", height: "22px", margin: 0, accentColor: "#FFC21A", flex: "none" }} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-consent" style={{ fontWeight: 500 }}>
                Also send it to our server for face and voice tests
              </label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                Off until you agree. The server deletes the file after the test.
              </span>
            </div>
          </div>
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>What we can test today</span>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <span style={{ fontWeight: 500 }}>Photo</span>
            <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #0BEBE9", color: "#0BEBE9", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
              Ready
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <span style={{ fontWeight: 500 }}>Voice note</span>
            <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
              Not connected
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", padding: "10px 0" }}>
            <span style={{ fontWeight: 500 }}>Short video</span>
            <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #9a9aa3", color: "#9a9aa3", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
              Not started
            </span>
          </div>
        </div>
      </main>
    </MobileShell>
  );
}
