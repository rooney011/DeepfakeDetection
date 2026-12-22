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

export default function HelpPage() {
  return (
    <WebsiteShell active="help">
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
            Help
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>How to read an answer</span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>The only three answers</h2>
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

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>Common questions</h2>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Can it tell me a photo is real?</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            No. No test can prove that. The best answer is &quot;No sign of manipulation found&quot;.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Is the report legal proof?</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            No. It is a first assessment. The fingerprint shows whether the file changed.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            The caller knew my credit limit. Is it my bank?
          </span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            Not for sure. Some scammers know the correct limit. Hang up and call the number printed on your card.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Is the agent a chatbot?</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            No. It is a small decision program that picks one test, reads the result, then runs another or stops. AI only words the report.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            What if the other person will not open my link?
          </span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            Then the refusal is a warning. The live check is for calls where you set the rules.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            Will newer fakes get past it?
          </span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            Some will. Challenges can be replaced, other tests still count, and Inconclusive is a valid answer.
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>What phones allow</h2>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 260px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Android 10 or newer</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            The app can be told about calls from numbers outside your contacts, and can show a small window over the call screen.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 260px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>iPhone</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            No pop-up for other apps&apos; calls. You open the caller check yourself.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 260px" }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Both</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            We cannot listen to normal phone calls or WhatsApp calls. The live check works only through our own link.
          </span>
        </div>
      </div>
    </WebsiteShell>
  );
}
