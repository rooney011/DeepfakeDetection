"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { FILE_ACCEPT } from "@/lib/fileCheck";
import { SERVER_PILLS, checkingTitle, useFileCheck, type FileCheckState } from "@/lib/fileCheckState";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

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

/** A finished check opens on the Reports page. */
const reportPage = (id: string) => `/reports?id=${encodeURIComponent(id)}`;

/** How long "Report generated" shows before the report opens. */
const ANNOUNCE_MS = 1500;

const ctaButton = {
  padding: "12px 22px",
  borderRadius: "999px",
  fontWeight: 500,
  fontSize: "13px",
  background: "#ffffff",
  color: "#070707",
  border: 0,
};

/**
 * The window over the page while a file is checked: progress and Stop, then "Report generated" before the report
 * opens, or the plain error words and Close. Focus stays inside it while it is open.
 */
function CheckWindow({ check, fileName, onClose }: { check: FileCheckState; fileName: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const end = check.end;
  const state = end?.kind === "generated" ? "generated" : end?.kind === "failed" ? "failed" : "running";

  // The window's one button has the focus, and keeps it: focus that leaves the window comes back.
  useEffect(() => {
    button.current?.focus();
  }, [state]);
  useEffect(() => {
    const keep = (event: FocusEvent) => {
      if (box.current && event.target instanceof Node && !box.current.contains(event.target)) button.current?.focus();
    };
    document.addEventListener("focusin", keep);
    return () => document.removeEventListener("focusin", keep);
  }, []);

  const title =
    state === "generated" ? "Report generated" : state === "failed" ? "Could not check this file" : check.kind ? checkingTitle(check.kind) : "Checking your file";

  return (
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => event.preventDefault()} // a file dropped here must not open in the tab
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "rgba(7,7,7,.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="check-window-title"
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            event.preventDefault(); // one button: Tab stays on it
            button.current?.focus();
          } else if (event.key === "Escape" && state === "failed") {
            onClose();
          }
        }}
        style={{ ...glassCard, width: "min(440px, 100%)", boxSizing: "border-box", padding: "24px", gap: "14px", background: "rgba(18,18,20,.82)" }}
      >
        <span id="check-window-title" style={{ fontSize: "20px", fontWeight: 500 }}>
          {title}
        </span>
        {fileName ? (
          <span style={{ fontSize: "13px", color: "#9a9aa3", overflowWrap: "anywhere" }}>{fileName}</span>
        ) : null}
        <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {end?.kind === "generated" ? (
            <span style={{ fontSize: "18px", fontWeight: 500, color: end.answerColor, letterSpacing: "-0.01em" }}>{end.answer}</span>
          ) : (
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{check.line ?? ""}</span>
          )}
        </div>
        <button
          ref={button}
          type="button"
          className="cta"
          onClick={() => (state === "generated" ? check.openReport() : state === "failed" ? onClose() : check.stop())}
          style={{ ...ctaButton, alignSelf: "flex-start" }}
        >
          {state === "generated" ? "Open the report" : state === "failed" ? "Close" : "Stop the check"}
        </button>
      </div>
    </div>
  );
}

export default function CheckFilePage() {
  const check = useFileCheck(reportPage, { announceMs: ANNOUNCE_MS });
  const picker = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const [fileName, setFileName] = useState("");
  const begin = (file: File | undefined) => {
    if (!file || check.running) return;
    setFileName(file.name);
    check.start(file);
  };
  const windowOpen =
    (check.running && !check.stopping) || check.end?.kind === "generated" || check.end?.kind === "failed";
  // When the window closes (Stop or Close), the focus goes back to the page's own button.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !windowOpen) chooseButton.current?.focus();
    wasOpen.current = windowOpen;
  }, [windowOpen]);
  const voicePill = SERVER_PILLS[check.server.voice];
  const videoPill = SERVER_PILLS[check.server.video];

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
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              begin(event.dataTransfer.files[0]);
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
            <span style={{ fontSize: "20px", fontWeight: 500 }}>
              {check.running && check.kind ? checkingTitle(check.kind) : "Drop a photo, voice note or short video"}
            </span>
            <span aria-live="polite" style={{ fontSize: "13px", color: "#c9c9cf", maxWidth: "46ch" }}>
              {check.line ??
                (check.consent
                  ? "A photo is tested on this phone first. With your consent, a photo with a face, a voice note or a video also goes to our server, which deletes it after the test."
                  : "A photo is tested on this phone. Nothing is uploaded and the file is not kept.")}
            </span>
            <input
              ref={picker}
              type="file"
              accept={FILE_ACCEPT}
              hidden
              onChange={(event) => {
                begin(event.target.files?.[0]);
                event.target.value = ""; // the same file can be picked again
              }}
            />
            <button
              ref={chooseButton}
              type="button"
              className="cta"
              onClick={() => (check.running ? check.stop() : picker.current?.click())}
              style={ctaButton}
            >
              {check.running ? "Stop the check" : "Choose a file"}
            </button>
          </div>

          <div style={glassCard}>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: 0, borderBottom: 0 }}>
              <input
                id="consent"
                type="checkbox"
                checked={check.consent}
                disabled={check.running}
                onChange={(event) => check.setConsent(event.target.checked)}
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

          <Link href="/check-said">Check what was said in a video or voice note</Link>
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
            <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: "999px", border: `1px solid ${voicePill.color}`, color: voicePill.color, fontSize: "12px" }}>
              {voicePill.text}
            </span>
            <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>Voice note</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Clips of 2 to 60 seconds. Needs the server.</span>
          </div>
          <div className="g" style={glassCard}>
            <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: "999px", border: `1px solid ${videoPill.color}`, color: videoPill.color, fontSize: "12px" }}>
              {videoPill.text}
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
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Likelihood is 0.90 or more, and a second test agrees. A strong voice sign needs no second test.</span>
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
      {windowOpen ? <CheckWindow check={check} fileName={fileName} onClose={check.dismiss} /> : null}
    </WebsiteShell>
  );
}
