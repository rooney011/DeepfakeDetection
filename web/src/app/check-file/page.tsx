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

export default function CheckFilePage() {
  return (
    <WebsiteShell active="check-file">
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
            Check a file
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>Photo, voice note or short video</span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "2 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div
            className="g"
            style={{
              borderRadius: "20px",
              border: "1.5px dashed rgba(255,255,255,.3)",
              background: "rgba(255,255,255,.04)",
              padding: "56px 24px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "14px",
              textAlign: "center",
            }}
          >
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "36px", height: "36px" }}>
              <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
            </svg>
            <span style={{ fontSize: "20px", fontWeight: 500 }}>Drop a photo, voice note or short video</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf", maxWidth: "46ch" }}>
              A photo is tested on this phone. Nothing is uploaded and the file is not kept.
            </span>
            <button
              type="button"
              className="cta"
              style={{
                padding: "12px 22px",
                borderRadius: "999px",
                fontWeight: 500,
                fontSize: "13px",
                background: "#ffffff",
                color: "#070707",
                border: 0,
              }}
            >
              Choose a file
            </button>
          </div>

          <div style={glassCard}>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: 0, borderBottom: 0 }}>
              <input
                id="consent"
                type="checkbox"
                style={{ width: "20px", height: "20px", margin: "2px 0 0", accentColor: "#FFC21A", flex: "none" }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="consent" style={{ fontWeight: 500 }}>
                  Also send this file to our server for face and voice tests
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Off until you agree. Without it, those tests are skipped and the file never leaves this phone. The server deletes the file after the test.
                </span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
            <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>What we can test today</h2>
          </div>
          <div className="g" style={glassCard}>
            <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: "999px", border: "1px solid #0BEBE9", color: "#0BEBE9", fontSize: "12px" }}>
              Ready
            </span>
            <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Photo</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              Finds fully AI-made images. Quality check, photo test and stability test, all on this phone.
            </span>
          </div>
          <div className="g" style={glassCard}>
            <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "12px" }}>
              Not connected
            </span>
            <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Voice note</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Clips of 2 to 60 seconds. Needs the server.</span>
          </div>
          <div className="g" style={glassCard}>
            <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: "999px", border: "1px solid #9a9aa3", color: "#9a9aa3", fontSize: "12px" }}>
              Not started
            </span>
            <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Short video</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              Picture and sound are scored separately, so a real face cannot hide a fake voice.
            </span>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>The only three answers</h2>
        <span style={{ fontSize: "12px", color: "#9a9aa3" }}>We never say a file is real</span>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 220px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answer 1</span>
          <span style={{ fontSize: "18px", fontWeight: 500, color: "#FFCB3D", letterSpacing: "-0.01em" }}>Likely manipulated</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Likelihood is 0.90 or more, and a second test agrees.</span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 220px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answer 2</span>
          <span style={{ fontSize: "18px", fontWeight: 500, color: "#0BEBE9", letterSpacing: "-0.01em" }}>No sign of manipulation found</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Every test that applies was run, and likelihood is 0.10 or less.</span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 220px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answer 3</span>
          <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Inconclusive</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Everything else. It always comes with a reason and a next step.</span>
        </div>
      </div>
    </WebsiteShell>
  );
}
