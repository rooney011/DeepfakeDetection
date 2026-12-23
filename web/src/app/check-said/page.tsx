"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import {
  SAID_ACCEPT,
  SAID_ANSWER_COLOURS,
  SAID_ANSWER_WORDS,
  SAID_NOTE_WORDS,
  SAID_WORDS,
  saidIdleLine,
  useSaidCheck,
} from "@/lib/said";
import { useRef } from "react";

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

/** The Sample pill of the report screens, also used for "Read by AI". */
const markPill = { padding: "5px 12px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "12px" };

export default function CheckSaidPage() {
  // Kept in memory only: never saved, never merged with the fake check.
  const check = useSaidCheck();
  const picker = useRef<HTMLInputElement>(null);
  const { result } = check;
  const sample = result?.source === "sample";

  return (
    <WebsiteShell active="check-said">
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
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>{SAID_WORDS.title}</h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>{SAID_WORDS.limit}</span>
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
            {SAID_WORDS.chip}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "2 1 440px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div
            className="g"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              check.pick(event.dataTransfer.files[0]);
            }}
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
            <span style={{ fontSize: "20px", fontWeight: 500, overflowWrap: "anywhere" }}>
              {check.running ? SAID_WORDS.runningTitle : check.file ? check.file.name : SAID_WORDS.pickTitle}
            </span>
            <span aria-live="polite" style={{ fontSize: "13px", color: "#c9c9cf", maxWidth: "46ch" }}>
              {check.line ?? saidIdleLine(check)}
            </span>
            <input
              ref={picker}
              type="file"
              accept={SAID_ACCEPT}
              hidden
              onChange={(event) => {
                check.pick(event.target.files?.[0]);
                event.target.value = ""; // the same file can be picked again
              }}
            />
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px" }}>
              <button
                type="button"
                className="cta"
                disabled={check.running}
                onClick={() => picker.current?.click()}
                style={{
                  minWidth: "72px",
                  minHeight: "44px",
                  padding: "0 16px",
                  borderRadius: "999px",
                  border: "1px solid rgba(255,255,255,.25)",
                  background: "rgba(255,255,255,.06)",
                  color: "#f4f4f5",
                  fontSize: "14px",
                  fontWeight: 500,
                }}
              >
                Choose a file
              </button>
              <button
                type="button"
                className="cta"
                onClick={() => (check.running ? check.stop() : check.start())}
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
                {check.running ? "Stop the check" : "Check"}
              </button>
            </div>
          </div>

          <div style={glassCard}>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: 0, borderBottom: 0 }}>
              <input
                id="said-consent"
                type="checkbox"
                checked={check.consent}
                disabled={check.running}
                onChange={(event) => check.setConsent(event.target.checked)}
                style={{ width: "20px", height: "20px", margin: "2px 0 0", accentColor: "#FFC21A", flex: "none" }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="said-consent" style={{ fontWeight: 500 }}>
                  {SAID_WORDS.consent}
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{SAID_WORDS.consentNote}</span>
              </div>
            </div>
          </div>

          {result ? (
            <div className="g" style={glassCard}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.transcriptLabel}</span>
                {sample ? <span style={markPill}>{SAID_WORDS.sample}</span> : null}
              </div>
              {result.transcript ? <span style={{ fontSize: "15px" }}>{result.transcript}</span> : null}
              {result.note ? <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{SAID_NOTE_WORDS[result.note]}</span> : null}
            </div>
          ) : null}

          {result?.claims.map((claim, i) => (
            <div key={i} className="g" style={glassCard}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Claim {i + 1}</span>
                <span style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {sample ? <span style={markPill}>{SAID_WORDS.sample}</span> : null}
                  <span style={markPill}>{SAID_WORDS.readByAi}</span>
                </span>
              </div>
              <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>{claim.text}</span>
              {claim.said.trim() ? (
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  {SAID_WORDS.saidLabel}: {claim.said}
                </span>
              ) : null}
              <span style={{ fontSize: "18px", fontWeight: 500, color: SAID_ANSWER_COLOURS[claim.answer], letterSpacing: "-0.01em" }}>
                {SAID_ANSWER_WORDS[claim.answer]}
              </span>
              <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{claim.reason}</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.sourcesLabel}</span>
              {claim.sources.length ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {claim.sources.map((source, j) => (
                    <a key={j} href={source.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: "13px" }}>
                      {source.site}
                    </a>
                  ))}
                </div>
              ) : (
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{SAID_WORDS.noSources}</span>
              )}
            </div>
          ))}
        </div>

        <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.nextStepLabel}</span>
            <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              {SAID_WORDS.nextStep}
            </span>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              {SAID_WORDS.aiCardTitle}
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{SAID_WORDS.aiCardText}</span>
          </div>
        </div>
      </div>
    </WebsiteShell>
  );
}
