"use client";

import { MobileShell } from "@/components/MobileShell";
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

/** The Sample pill of the phone result screen, also used for "Read by AI". */
const markPill = { padding: "4px 10px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "11px", whiteSpace: "nowrap" as const, flex: "none" };

export default function MobileSaidPage() {
  // Kept in memory only: never saved, never merged with the fake check.
  const check = useSaidCheck();
  const picker = useRef<HTMLInputElement>(null);
  const { result } = check;
  const sample = result?.source === "sample";

  return (
    <MobileShell active="file">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <span aria-hidden="true" style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#FFC21A", boxShadow: "0 0 16px rgba(255,194,26,.8)", flex: "none" }} />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>{SAID_WORDS.title}</h1>
        </div>
        <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.limit}</span>

        <div
          className="g"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            check.pick(event.dataTransfer.files[0]);
          }}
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
          <span style={{ fontSize: "18px", fontWeight: 500, overflowWrap: "anywhere" }}>
            {check.running ? SAID_WORDS.runningTitle : check.file ? check.file.name : SAID_WORDS.pickTitle}
          </span>
          <span aria-live="polite" style={{ fontSize: "13px", color: "#c9c9cf" }}>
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
          <div style={{ display: "flex", gap: "10px", alignSelf: "stretch", marginTop: "4px" }}>
            <button
              type="button"
              className="cta"
              disabled={check.running}
              onClick={() => picker.current?.click()}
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
              Choose a file
            </button>
            <button
              type="button"
              className="cta"
              onClick={() => (check.running ? check.stop() : check.start())}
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
              {check.running ? "Stop the check" : "Check"}
            </button>
          </div>
        </div>

        <div style={mobileCard}>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: 0 }}>
            <input
              id="m-said-consent"
              type="checkbox"
              checked={check.consent}
              disabled={check.running}
              onChange={(event) => check.setConsent(event.target.checked)}
              style={{ width: "22px", height: "22px", margin: 0, accentColor: "#FFC21A", flex: "none" }}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-said-consent" style={{ fontWeight: 500 }}>
                {SAID_WORDS.consent}
              </label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.consentNote}</span>
            </div>
          </div>
        </div>

        {result ? (
          <div className="g" style={{ ...mobileCard, gap: "6px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.transcriptLabel}</span>
              {sample ? <span style={markPill}>{SAID_WORDS.sample}</span> : null}
            </div>
            {result.transcript ? <span style={{ fontSize: "14px" }}>{result.transcript}</span> : null}
            {result.note ? <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{SAID_NOTE_WORDS[result.note]}</span> : null}
          </div>
        ) : null}

        {result?.claims.map((claim, i) => (
          <div key={i} className="g" style={{ ...mobileCard, gap: "6px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Claim {i + 1}</span>
              <span style={{ display: "flex", gap: "6px" }}>
                {sample ? <span style={markPill}>{SAID_WORDS.sample}</span> : null}
                <span style={markPill}>{SAID_WORDS.readByAi}</span>
              </span>
            </div>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>{claim.text}</span>
            {claim.said.trim() ? (
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                {SAID_WORDS.saidLabel}: {claim.said}
              </span>
            ) : null}
            <span style={{ fontSize: "18px", fontWeight: 500, letterSpacing: "-0.01em", color: SAID_ANSWER_COLOURS[claim.answer] }}>
              {SAID_ANSWER_WORDS[claim.answer]}
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{claim.reason}</span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.sourcesLabel}</span>
            {claim.sources.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>
                {claim.sources.map((source, j) => (
                  <a
                    key={j}
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: "13px", minHeight: "44px", display: "flex", alignItems: "center" }}
                  >
                    {source.site}
                  </a>
                ))}
              </div>
            ) : (
              <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{SAID_WORDS.noSources}</span>
            )}
          </div>
        ))}

        <div style={mobileCard}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{SAID_WORDS.nextStepLabel}</span>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            {SAID_WORDS.nextStep}
          </span>
        </div>
      </main>
    </MobileShell>
  );
}
