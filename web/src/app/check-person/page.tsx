"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { phaseLabel, useCheckerCall } from "@/lib/callChecker";
import { language } from "@/lib/settings";
import { ANSWER_LABELS, isSample, liveWords, translate } from "@dfd/engine";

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

// Pavan's "Copy link" button. The call buttons next to it use the same style.
const ctaButton = {
  padding: "12px 18px",
  borderRadius: "999px",
  fontWeight: 500,
  fontSize: "13px",
  minHeight: "20px",
  background: "#ffffff",
  color: "#070707",
  border: 0,
};

export default function CheckPersonPage() {
  // The checker's side of the live check: the room, the other person's video, the face and hand tracker on this
  // device, and the likelihood after each move. Every live result is a sample until the limits are fitted.
  const c = useCheckerCall();
  const sample = () => translate("Sample", language());
  const result = c.result;
  // Pavan's text in the tracking box, shown only while there is no video under it.
  const faceText = c.problem ? c.problem : c.hasVideo ? null : "The other person's face is tracked here";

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
          {[phaseLabel(c.phase, c.running), "No results measured yet"].map((label) => (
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
            {/* The other person's video. Muted: the tracker reads its frames, and the sound plays below. */}
            <video
              ref={c.videoRef}
              autoPlay
              playsInline
              muted
              style={{
                display: c.hasVideo ? "block" : "none",
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                borderRadius: "20px",
              }}
            />
            <audio ref={c.audioRef} autoPlay />
            {/* This checker's own camera, small in the corner, mirrored. Muted: no echo. The tracker never reads it. */}
            <video
              ref={c.selfVideoRef}
              autoPlay
              playsInline
              muted
              style={{
                display: c.hasSelfVideo ? "block" : "none",
                position: "absolute",
                right: "14px",
                bottom: "14px",
                width: "25%",
                height: "auto",
                borderRadius: "12px",
                border: "1px solid rgba(255,255,255,.12)",
                transform: "scaleX(-1)",
                zIndex: 1,
              }}
            />
            <div style={{ position: "relative", width: "38%", aspectRatio: "3 / 4", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
              <span aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, width: "34px", height: "34px", borderTop: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
              <span aria-hidden="true" style={{ position: "absolute", top: 0, right: 0, width: "34px", height: "34px", borderTop: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
              <span aria-hidden="true" style={{ position: "absolute", bottom: 0, left: 0, width: "34px", height: "34px", borderBottom: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
              <span aria-hidden="true" style={{ position: "absolute", bottom: 0, right: 0, width: "34px", height: "34px", borderBottom: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
              {faceText && (
                <span style={{ fontSize: "13px", color: "#c9c9cf", padding: "12px" }}>
                  {faceText}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: `3px solid ${c.activeMove === "live_turn" ? "#ffffff" : "#6f6f78"}`, paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Step 1{c.moves.live_turn.sample ? ` \u00b7 ${sample()}` : ""}</span>
              <span style={{ fontWeight: 500 }}>{c.moves.live_turn.finding ?? "Turn your head left and right"}</span>
            </div>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: `3px solid ${c.activeMove === "live_hand" ? "#ffffff" : "#6f6f78"}`, paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Step 2{c.moves.live_hand.sample ? ` \u00b7 ${sample()}` : ""}</span>
              <span style={{ fontWeight: 500 }}>{c.moves.live_hand.finding ?? "Pass a hand across your face"}</span>
            </div>
            {(c.voiceConsent || c.voice.finding !== null) && (
              // The voice test, only when the checker ticked it: the same step card.
              <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: `3px solid ${c.running && c.instruction === translate(liveWords.count, language()) ? "#ffffff" : "#6f6f78"}`, paddingTop: "12px" }}>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Voice{c.voice.probability !== null ? ` \u00b7 ${Math.round(c.voice.probability * 100)}%` : ""}{c.voice.sample ? ` \u00b7 ${sample()}` : ""}</span>
                <span style={{ fontWeight: 500 }}>{c.voice.finding ?? "Count from one to ten out loud"}</span>
              </div>
            )}
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #ffffff", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood after each step{c.likelihoodSample ? ` \u00b7 ${sample()}` : ""}</span>
              <span style={{ fontWeight: 500 }}>{c.likelihood === null ? "No result yet" : `${Math.round(c.likelihood * 100)}%`}</span>
            </div>
          </div>
        </div>

        <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          {c.running && (
            // What the other person is being asked now, in this screen's language.
            <div className="g" style={glassCard}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Asking them now</span>
              <span style={{ fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>
                {c.instruction ?? "Getting ready"}
              </span>
            </div>
          )}
          {!c.running && result && (
            // The finished live check. Saved on this device with saveReport (no video, no frames).
            <div className="g" style={glassCard}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Result{isSample(result) ? ` \u00b7 ${sample()}` : ""}</span>
              <span style={{ fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>
                {translate(ANSWER_LABELS[result.answer], language())}
              </span>
              <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{result.reason}</span>
              <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{result.nextStep}</span>
            </div>
          )}
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Your link</span>
            <span style={{ fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "15px", overflowWrap: "anywhere" }}>
              {c.link}
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              Send it to the person you want to check. They open it in their browser.
            </span>
            {/* Team decision, 23 Dec: the checker's video is sent too, so say so. Text only, in Pavan's line style. */}
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              During the call, your camera and microphone go to the other person. We do not record the call.
            </span>
            <div style={{ alignSelf: "flex-start", display: "flex", flexWrap: "wrap", gap: "10px" }}>
              <button type="button" className="cta" onClick={() => void c.copyLink()} style={ctaButton}>
                {c.copied === "yes" ? "Copied" : c.copied === "failed" ? "Could not copy" : "Copy link"}
              </button>
              {!c.inCall && (
                <button type="button" className="cta" onClick={() => void c.startCall()} style={ctaButton}>
                  Start the call
                </button>
              )}
              {c.phase === "connected" && (
                <button
                  type="button"
                  className="cta"
                  onClick={() => (c.running ? c.stopCheck() : void c.startCheck())}
                  style={ctaButton}
                >
                  {c.running ? "Stop the check" : "Start the check"}
                </button>
              )}
              {c.inCall && (
                <button type="button" className="cta" onClick={c.hangUp} style={ctaButton}>
                  Hang up
                </button>
              )}
            </div>
          </div>
          <div className="g" style={glassCard}>
            {/* The voice test's consent, off by default (CLAUDE.md rule 7). The tick-box markup of the file check. */}
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: 0, borderBottom: 0 }}>
              <input
                id="voice-consent"
                type="checkbox"
                checked={c.voiceConsent}
                disabled={c.running}
                onChange={(event) => c.setVoiceConsent(event.target.checked)}
                style={{ width: "20px", height: "20px", margin: "2px 0 0", accentColor: "#FFC21A", flex: "none" }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="voice-consent" style={{ fontWeight: 500 }}>
                  Also test their voice on our server.
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  We record about 8 seconds of the call&apos;s sound and the server deletes it after the test.
                </span>
              </div>
            </div>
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
