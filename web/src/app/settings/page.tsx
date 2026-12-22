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

const checkboxStyle = {
  width: "20px",
  height: "20px",
  margin: "2px 0 0",
  accentColor: "#FFC21A",
  flex: "none" as const,
};

export default function SettingsPage() {
  return (
    <WebsiteShell active="settings">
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
            Settings
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>
            What leaves this phone, and what never does
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...glassCard, gap: 0 }}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Privacy
            </span>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-server" type="checkbox" style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-server" style={{ fontWeight: 500 }}>
                  Send media to our server for face and voice tests
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Off until you agree. We ask again for each file.
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-keep" type="checkbox" defaultChecked disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-keep" style={{ fontWeight: 500 }}>Never keep uploaded media</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Always on. Files are processed, then deleted.
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-phone" type="checkbox" defaultChecked disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-phone" style={{ fontWeight: 500 }}>Never log phone numbers</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Always on.</span>
              </div>
            </div>
          </div>

          <div style={{ ...glassCard, gap: 0 }}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Caller check
            </span>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-popup" type="checkbox" disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-popup" style={{ fontWeight: 500 }}>
                  Show a pop-up when an unknown number calls
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Android 10 or newer. Not built yet.</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-word" type="checkbox" defaultChecked disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-word" style={{ fontWeight: 500 }}>
                  Never show the word &quot;Spam&quot; on a call
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Always on. We cannot know that while it rings.
                </span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...glassCard, gap: 0 }}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Report
            </span>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-ai" type="checkbox" style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-ai" style={{ fontWeight: 500 }}>Let AI reword the report</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Optional. It only rewords finished facts. A fixed template is used if it fails.
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-hash" type="checkbox" defaultChecked style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-hash" style={{ fontWeight: 500 }}>Add the file fingerprint (SHA-256)</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Shows whether the file changed after the check.
                </span>
              </div>
            </div>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Language
            </span>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <input id="s-en" name="lang" type="radio" defaultChecked style={{ width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" }} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <label htmlFor="s-en" style={{ fontWeight: 500 }}>English</label>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Ready</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <input id="s-te" name="lang" type="radio" disabled style={{ width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" }} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <label htmlFor="s-te" style={{ fontWeight: 500 }}>Telugu</label>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Not started</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <input id="s-hi" name="lang" type="radio" disabled style={{ width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" }} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <label htmlFor="s-hi" style={{ fontWeight: 500 }}>Hindi</label>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Not started</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </WebsiteShell>
  );
}
