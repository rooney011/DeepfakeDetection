"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { FACE_MODEL, PHOTO_MODEL, TARGETS, VOICE_MODEL } from "@/lib/modelFacts";
import { serverUrl } from "@/lib/settings";
import { serverHealth, type ServerHealth } from "@dfd/engine";
import { useEffect, useRef, useState } from "react";

// What each model can and cannot do. Every number comes from src/lib/modelFacts.ts (measured, CLAUDE.md section 9);
// the server line is read live from /health. The live check has no measured results, so it shows no number.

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

const pillButton = {
  padding: "10px 18px",
  borderRadius: "999px",
  border: "1px solid rgba(255,255,255,.14)",
  background: "rgba(255,255,255,.05)",
  color: "#f4f4f5",
  fontSize: "13px",
  flex: "none" as const,
};

const statusPill = (color: string) =>
  ({ alignSelf: "flex-start", padding: "5px 12px", borderRadius: "999px", border: `1px solid ${color}`, color, fontSize: "12px" }) as const;

const cardTitle = { fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" } as const;
const cardText = { fontSize: "13px", color: "#c9c9cf" } as const;
const cardLabel = { fontSize: "12px", color: "#9a9aa3" } as const;
const bigNumber = { fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" } as const;
const limitList = { margin: 0, paddingLeft: "20px", display: "flex", flexDirection: "column" as const, gap: "8px", color: "#c9c9cf", fontSize: "13px" };

type Live = "checking" | "ready" | "loading" | "failed" | "missing" | "unreachable";

const LIVE: Readonly<Record<Live, { pill: string; word: string; color: string }>> = {
  checking: { pill: "Checking the server", word: "checking", color: "#9a9aa3" },
  ready: { pill: "Ready", word: "ready", color: "#0BEBE9" },
  loading: { pill: "Loading", word: "loading", color: "#FFC940" },
  failed: { pill: "Not working", word: "not working", color: "#FFC940" },
  missing: { pill: "Not on this server", word: "not on this server", color: "#FFC940" },
  unreachable: { pill: "Server not reachable", word: "not reachable", color: "#FFC940" },
};

/** undefined: still asking; null: the server could not be reached. */
function liveState(health: ServerHealth | null | undefined, model: string): Live {
  if (health === undefined) return "checking";
  if (health === null) return "unreachable";
  const value = health.models[model];
  if (value === "ready") return "ready";
  if (value === "loading" || value === "not loaded") return "loading";
  return value ? "failed" : "missing";
}

function serverLine(health: ServerHealth | null | undefined): string {
  if (health === undefined) return "Checking the model server…";
  if (health === null) return "Model server: Server not reachable. The photo test still runs on this device.";
  const busy = health.busy ? " Busy with another check." : "";
  return `Model server: voice test ${LIVE[liveState(health, "voice")].word}, face-swap test ${LIVE[liveState(health, "face")].word}.${busy}`;
}

function NumberRow({ value, label, note, last }: { value: string; label: string; note?: string; last?: boolean }) {
  return (
    <div style={{ padding: "14px 0", borderBottom: last ? undefined : "1px solid rgba(255,255,255,.07)", display: "flex", flexDirection: "column", gap: "4px" }}>
      <span style={cardLabel}>{label}</span>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px" }}>
        <span style={bigNumber}>{value}</span>
        {note ? <span style={cardLabel}>{note}</span> : null}
      </div>
    </div>
  );
}

export default function ModelsPage() {
  const [health, setHealth] = useState<ServerHealth | null | undefined>(undefined);
  const latest = useRef(0);
  const check = () => {
    const ticket = ++latest.current;
    setHealth(undefined);
    void serverHealth(serverUrl()).then((result) => {
      if (ticket === latest.current) setHealth(result);
    });
  };
  useEffect(check, []);
  const voice = LIVE[liveState(health, "voice")];
  const face = LIVE[liveState(health, "face")];

  return (
    <WebsiteShell active="models">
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
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>Models</h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>What each one can and cannot do, measured on our own data</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
          <span role="status" style={{ fontSize: "13px", color: "#c9c9cf" }}>
            {serverLine(health)}
          </span>
          <button type="button" className="chip" onClick={check} disabled={health === undefined} style={pillButton}>
            Check again
          </button>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>Photo model</h2>
        <span style={{ color: "#9a9aa3", fontSize: "14px" }}>
          Measured {PHOTO_MODEL.measured} on {PHOTO_MODEL.unseen} unseen photos ({PHOTO_MODEL.photos} in all, one split)
        </span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 260px" }}>
          <span style={statusPill("#0BEBE9")}>On this device</span>
          <span style={cardTitle}>Photo test</span>
          <span style={cardText}>
            Community Forensics ViT-Small, with its last layer re-tuned and calibrated by our team. It runs in your browser: the
            photo is not uploaded, and it works offline after your first visit.
          </span>
          <span style={{ ...cardLabel, marginTop: "6px" }}>Limits</span>
          <ul style={limitList}>
            {PHOTO_MODEL.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </div>
        <div className="g" style={{ ...glassCard, flex: "2 1 460px", gap: "12px" }}>
          <span style={cardLabel}>Right answers, and real photos wrongly called AI-made</span>
          <div style={{ overflowX: "auto", borderRadius: "14px", border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.03)" }}>
            <table className="t" style={{ minWidth: "480px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "31%" }}>Photos</th>
                  <th scope="col" style={{ width: "23%" }}>Open model alone</th>
                  <th scope="col" style={{ width: "20%" }}>After tuning</th>
                  <th scope="col" style={{ width: "26%" }}>Real photos called AI-made</th>
                </tr>
              </thead>
              <tbody>
                {PHOTO_MODEL.rows.map((row) => (
                  <tr key={row.name}>
                    <th scope="row">{row.name}</th>
                    <td style={{ fontVariantNumeric: "tabular-nums", color: "#c9c9cf" }}>{row.open}%</td>
                    <td style={{ fontVariantNumeric: "tabular-nums", color: "#0BEBE9" }}>{row.tuned}%</td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>{row.realCalledAi}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>On our server</h2>
        <span style={{ color: "#9a9aa3", fontSize: "14px" }}>Only when you agree. The server deletes the file after the test.</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={statusPill(voice.color)}>{voice.pill}</span>
          <span style={cardTitle}>Voice test</span>
          <span style={cardText}>
            Indic voice detector F-01. Its score was fitted on {VOICE_MODEL.fitted} on {VOICE_MODEL.fitClips} clips, our own voices
            and AI copies of them included.
          </span>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <NumberRow value={`${VOICE_MODEL.teamRight}%`} label="Right on unseen team clips" note={`${VOICE_MODEL.teamClips} clips`} />
            <NumberRow value={`${VOICE_MODEL.fakesCaught}%`} label="AI-made team clips caught" />
            <NumberRow value="None" label="Real team clips called AI-made" />
            <NumberRow value={`${VOICE_MODEL.publicRight}%`} label="Right on public clips" note={`${VOICE_MODEL.publicClips} clips`} last />
          </div>
          <span style={cardLabel}>Limits</span>
          <ul style={limitList}>
            {VOICE_MODEL.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={statusPill(face.color)}>{face.pill}</span>
          <span style={cardTitle}>Face-swap test</span>
          <span style={cardText}>GenD, CLIP version. Not trustworthy yet, so it gives a weak sign at most.</span>
          <span style={{ ...cardLabel, marginTop: "6px" }}>The open model, which the server uses</span>
          <span style={cardText}>
            On {FACE_MODEL.openSampleFaces} sample faces it caught {FACE_MODEL.openFakesCaught} fakes, but also flagged{" "}
            {FACE_MODEL.openRealFlagged} real faces.
          </span>
          <span style={{ ...cardLabel, marginTop: "6px" }}>A re-tuned version, 23 Dec 2026</span>
          <span style={cardText}>
            {FACE_MODEL.tunedPublicRight}% right on {FACE_MODEL.tunedPublicFaces} public faces, but on our own team&apos;s swapped faces
            it caught as few as {FACE_MODEL.tunedTeamCaught}%. The server does not use it.
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>Other checks</h2>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={statusPill("#FFC940")}>No measured results yet</span>
          <span style={cardTitle}>Live check</span>
          <span style={cardText}>
            Watches the other person&apos;s face and hand during a call through our link, on your device. It has not been
            measured on real people yet, so its results show Sample until it is fitted on our own recordings.
          </span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 320px" }}>
          <span style={statusPill("#9a9aa3")}>Read by AI</span>
          <span style={cardTitle}>Check what was said</span>
          <span style={cardText}>
            Read by Google&apos;s Gemini AI, not our model. It writes down the words in a video or voice note, picks claims that can be
            checked, and reads web sources. The file goes to our server and to Google only if you agree. The result always shows
            its sources and is never merged with the fake result.
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
        <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>Targets for the final</h2>
        <span style={{ color: "#9a9aa3", fontSize: "14px" }}>These are targets, not results</span>
      </div>
      <div className="g" style={glassCard}>
        <ul style={limitList}>
          {TARGETS.map((target) => (
            <li key={target}>Target: {target.charAt(0).toLowerCase() + target.slice(1)}</li>
          ))}
        </ul>
      </div>
    </WebsiteShell>
  );
}
