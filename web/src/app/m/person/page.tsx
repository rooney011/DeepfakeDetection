"use client";

import { MobileShell } from "@/components/MobileShell";
import { phaseLabel, useCheckerCall } from "@/lib/callChecker";
import { joinCodeFromLink, joinWords, useJoinedCall } from "@/lib/callJoin";
import { language } from "@/lib/settings";
import { ANSWER_LABELS, isSample, liveWords, translate } from "@dfd/engine";
import { useEffect, useState } from "react";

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

const videoBox = {
  position: "relative" as const,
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
};

const videoFill = {
  position: "absolute" as const,
  inset: 0,
  width: "100%",
  height: "100%",
  objectFit: "cover" as const,
  borderRadius: "20px",
};

// The small view of this person's own camera in a corner of the video box, like a video call. Mirrored like a mirror,
// with the box's thin border.
const selfView = {
  position: "absolute" as const,
  right: "10px",
  bottom: "10px",
  width: "25%",
  height: "auto",
  borderRadius: "12px",
  border: "1px solid rgba(255,255,255,.13)",
  transform: "scaleX(-1)",
};

// Pavan's two button styles in this screen: "Copy link" and "Share".
const primaryButton = {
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
};

const secondaryButton = {
  ...primaryButton,
  background: "rgba(255,255,255,.06)",
  color: "#f4f4f5",
  border: "1px solid rgba(255,255,255,.22)",
};

function Header({ title, status }: { title: string; status: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
      <span aria-hidden="true" style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#FFC21A", boxShadow: "0 0 16px rgba(255,194,26,.8)", flex: "none" }} />
      <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
        {title}
      </h1>
      <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #9a9aa3", color: "#9a9aa3", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
        {status}
      </span>
    </div>
  );
}

function FaceFrame({ text }: { text: string | null }) {
  return (
    <div style={{ position: "relative", width: "130px", height: "170px", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <span aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, width: "28px", height: "28px", borderTop: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
      <span aria-hidden="true" style={{ position: "absolute", top: 0, right: 0, width: "28px", height: "28px", borderTop: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
      <span aria-hidden="true" style={{ position: "absolute", bottom: 0, left: 0, width: "28px", height: "28px", borderBottom: "1.5px solid #ffffff", borderLeft: "1.5px solid #ffffff" }} />
      <span aria-hidden="true" style={{ position: "absolute", bottom: 0, right: 0, width: "28px", height: "28px", borderBottom: "1.5px solid #ffffff", borderRight: "1.5px solid #ffffff" }} />
      {text && <span style={{ fontSize: "12px", color: "#c9c9cf", padding: "10px" }}>{text}</span>}
    </div>
  );
}

function StepCard({ caption, label, active }: { caption: string; label: string; active: boolean }) {
  return (
    <div className="s" style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px", borderTop: `3px solid ${active ? "#ffffff" : "#6f6f78"}`, paddingTop: "10px" }}>
      <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{caption}</span>
      <span style={{ fontWeight: 500, fontSize: "13px" }}>{label}</span>
    </div>
  );
}

const infoCard = (
  <div style={mobileCard}>
    <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
      A face swap has to guess what is behind the hand, and it often breaks. This works only through our link, not on normal or WhatsApp calls.
    </span>
  </div>
);

/** The person running the check: makes the link, watches the other person's video, sees the likelihood. */
function CheckerScreen({ ready }: { ready: boolean }) {
  const c = useCheckerCall();
  const sample = () => translate("Sample", language());
  const result = c.result;
  // Pavan's text in the tracking box, shown only while there is no video under it.
  const faceText = c.problem ? c.problem : c.hasVideo ? null : "Their face is tracked here";

  return (
    <MobileShell active="person">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <Header title="Check a person" status={phaseLabel(c.phase, c.running)} />

        <div style={videoBox}>
          {/* The other person's video. Muted: the tracker reads its frames, and the sound plays separately. */}
          <video ref={c.videoRef} autoPlay playsInline muted style={{ ...videoFill, display: c.hasVideo ? "block" : "none" }} />
          <audio ref={c.audioRef} autoPlay />
          <FaceFrame text={faceText} />
          {/* This checker's own camera, small in the corner. Muted: no echo. */}
          <video ref={c.selfVideoRef} autoPlay playsInline muted style={{ ...selfView, display: c.hasSelfVideo ? "block" : "none" }} />
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <StepCard
            caption={`Step 1${c.moves.live_turn.sample ? ` \u00b7 ${sample()}` : ""}`}
            label={c.moves.live_turn.finding ?? "Turn head left and right"}
            active={c.activeMove === "live_turn"}
          />
          <StepCard
            caption={`Step 2${c.moves.live_hand.sample ? ` \u00b7 ${sample()}` : ""}`}
            label={c.moves.live_hand.finding ?? "Hand across the face"}
            active={c.activeMove === "live_hand"}
          />
          <StepCard
            caption={`Likelihood${c.likelihoodSample ? ` \u00b7 ${sample()}` : ""}`}
            label={c.likelihood === null ? "No result yet" : `${Math.round(c.likelihood * 100)}%`}
            active
          />
        </div>

        {(c.voiceConsent || c.voice.finding !== null) && (
          // The voice test, only when the checker ticked it: the same step card, in a row of its own.
          <div style={{ display: "flex", gap: "12px" }}>
            <StepCard
              caption={`Voice${c.voice.probability !== null ? ` \u00b7 ${Math.round(c.voice.probability * 100)}%` : ""}${c.voice.sample ? ` \u00b7 ${sample()}` : ""}`}
              label={c.voice.finding ?? "Count from one to ten"}
              active={c.running && c.instruction === translate(liveWords.count, language())}
            />
          </div>
        )}

        {c.running && (
          // What the other person is being asked now, in this screen's language.
          <div style={mobileCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Asking them now</span>
            <span style={{ fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>{c.instruction ?? "Getting ready"}</span>
          </div>
        )}

        {!c.running && result && (
          // The finished live check. Saved on this device with saveReport (no video, no frames).
          <div style={mobileCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Result{isSample(result) ? ` \u00b7 ${sample()}` : ""}</span>
            <span style={{ fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>
              {translate(ANSWER_LABELS[result.answer], language())}
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{result.reason}</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{result.nextStep}</span>
          </div>
        )}

        {ready && (
          <div style={mobileCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Your link</span>
            <span style={{ fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "15px", overflowWrap: "anywhere" }}>
              {c.link}
            </span>
            {/* Team decision, 23 Dec: the checker's video is sent too, so say so. Text only, in the screen's line style. */}
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              During the call, your camera and microphone go to the other person. We do not record the call.
            </span>
            <div style={{ display: "flex", gap: "10px" }}>
              <button type="button" className="cta" onClick={() => void c.copyLink()} style={primaryButton}>
                {c.copied === "yes" ? "Copied" : c.copied === "failed" ? "Could not copy" : "Copy link"}
              </button>
              <button type="button" className="cta" onClick={() => void c.shareLink()} style={secondaryButton}>
                Share
              </button>
            </div>
            <div style={{ display: "flex", gap: "10px" }}>
              {!c.inCall && (
                <button type="button" className="cta" onClick={() => void c.startCall()} style={primaryButton}>
                  Start the call
                </button>
              )}
              {c.phase === "connected" && (
                <button
                  type="button"
                  className="cta"
                  onClick={() => (c.running ? c.stopCheck() : void c.startCheck())}
                  style={primaryButton}
                >
                  {c.running ? "Stop the check" : "Start the check"}
                </button>
              )}
              {c.inCall && (
                <button type="button" className="cta" onClick={c.hangUp} style={secondaryButton}>
                  Hang up
                </button>
              )}
            </div>
          </div>
        )}

        {ready && (
          // The voice test's consent, off by default (CLAUDE.md rule 7). The tick-box markup of the file check.
          <div style={mobileCard}>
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
        )}

        {infoCard}
      </main>
    </MobileShell>
  );
}

/**
 * The person being checked, who opened the link. They see the checker's video, their own camera and only our five instruction sentences
 * (onInstruction drops anything else). No likelihood and no result is ever shown here.
 */
function JoinScreen({ code }: { code: string }) {
  const j = useJoinedCall(code);
  // Text in the tracking box only while there is no video under it. The instructions go in the card below.
  const faceText = j.problem ? j.problem : j.hasVideo ? null : "Your camera shows here";

  return (
    <MobileShell active="person">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <Header title="Live check" status={phaseLabel(j.phase, j.running)} />

        <div style={videoBox}>
          {/* The checker's video, once it arrives. Muted: their sound plays once, from the audio element. */}
          <video ref={j.remoteVideoRef} autoPlay playsInline muted style={{ ...videoFill, display: j.hasRemoteVideo ? "block" : "none" }} />
          {/* This person's own camera, mirrored like a mirror. Muted so they do not hear themselves. Large until the
              checker's video arrives, then small in the corner. */}
          <video
            ref={j.ownVideoRef}
            autoPlay
            playsInline
            muted
            style={{ ...(j.hasRemoteVideo ? selfView : videoFill), display: j.hasVideo ? "block" : "none", transform: "scaleX(-1)" }}
          />
          <audio ref={j.audioRef} autoPlay />
          <FaceFrame text={faceText} />
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <StepCard caption="Step 1" label="Turn head left and right" active={false} />
          <StepCard caption="Step 2" label="Hand across the face" active={false} />
        </div>

        <div style={mobileCard}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>This call</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
            {j.running ? joinWords.running : j.checkOver ? joinWords.over : joinWords.ready}
          </span>
          {/* Told before joining, and while on the call: the checker may send a few seconds of this person's voice. */}
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{joinWords.voice}</span>
          {j.running && j.instruction && (
            // One of our five instruction sentences, in this person's language. Nothing else from the call is shown.
            <span style={{ fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>{j.instruction}</span>
          )}
          <div style={{ display: "flex", gap: "10px" }}>
            {j.inCall ? (
              <button type="button" className="cta" onClick={j.leave} style={secondaryButton}>
                Leave the call
              </button>
            ) : (
              <button type="button" className="cta" onClick={() => void j.join()} style={primaryButton}>
                Join the call
              </button>
            )}
          </div>
        </div>

        {infoCard}
      </main>
    </MobileShell>
  );
}

export default function MobilePersonPage() {
  // undefined until the link has been read in the browser; null when this is not a join link.
  const [joinCode, setJoinCode] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const read = () => setJoinCode(joinCodeFromLink(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (typeof joinCode === "string") return <JoinScreen key={joinCode} code={joinCode} />;
  return <CheckerScreen ready={joinCode === null} />;
}
