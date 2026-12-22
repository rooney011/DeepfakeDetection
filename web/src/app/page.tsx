"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { ANSWER_COLORS, findingWithSample, formatLikelihood, likelihoodLine, shortHash, viewReport } from "@/lib/fileReportView";
import { latestReport } from "@/lib/reports";
import { language } from "@/lib/settings";
import Link from "next/link";
import { useEffect, useState } from "react";

const glassCard = {
  borderRadius: "16px",
  background: "rgba(255,255,255,.045)",
  border: "1px solid rgba(255,255,255,.12)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
} as const;

interface DashStep {
  n: number;
  name: string;
  /** The short line on the step card. */
  card: string;
  /** The line in the table's Result column. */
  result: string;
  why: string;
  likelihood: number;
  time: string;
  border: string;
}

interface DashContent {
  notice: string;
  title: string;
  /** Next to the title: the file name in the sample, the short fingerprint for a saved check. */
  subtitle: string;
  chips: string[];
  /** Over the answer card. */
  which: string;
  /** "Sample" in the chosen language when any step is a sample, otherwise null. */
  sample: string | null;
  answer: string;
  answerColor: string;
  reason: string;
  likelihood: number;
  chart: ReturnType<typeof likelihoodLine>;
  testsRun: string;
  testsTime: string;
  testNames: string;
  fingerprintLabel: string;
  fingerprint: string;
  steps: DashStep[];
  nextStep: string;
  stopWhy: string;
}

/** Shown until this device has a check of its own. Every value in it is a sample. */
const SAMPLE: DashContent = {
  notice: "Sample check shown. Model numbers are measured.",
  title: "Photo check",
  subtitle: "forwarded_photo.jpg",
  chips: ["Sample", "Photo", "Ran on this phone", "Nothing uploaded"],
  which: "Sample check",
  sample: "Sample",
  answer: "Likely manipulated",
  answerColor: "#FFCB3D",
  reason: "Likelihood is 0.90 or more, and a second test agrees.",
  likelihood: 0.94,
  chart: {
    line: "M4 30H50L62 8H140",
    fill: "M4 30H50L62 8H140V52H4z",
    end: { x: 140, y: 8 },
    label: "Likelihood rose from 0.50 to 0.94 after the photo test and stayed there",
  },
  testsRun: "3",
  testsTime: "in 2.1 s",
  testNames: "Quality check, photo test, stability test",
  fingerprintLabel: "File fingerprint (SHA-256), sample",
  fingerprint: "9f2c41d8…b07e3a15",
  steps: [
    { n: 1, name: "Quality check", card: "Clear enough to test", result: "Clear enough to test", why: "A blurry photo cannot be judged", likelihood: 0.5, time: "0.2 s", border: "#6f6f78" },
    { n: 2, name: "Photo test", card: "0.96 chance of AI-made", result: "0.96 chance of AI-made", why: "The most useful test left", likelihood: 0.94, time: "1.4 s", border: "#FFC21A" },
    { n: 3, name: "Stability test", card: "0.91, the sign held", result: "0.91 after a small change", why: "A second test must agree", likelihood: 0.94, time: "0.5 s", border: "#FFC940" },
  ],
  nextStep: "Ask the sender for the original file",
  stopWhy: "A rule gave an answer",
};

const STEP_BORDERS = { strong_fake: "#FFC21A", weak_fake: "#FFC940", none: "#6f6f78", not_useful: "#6f6f78" } as const;

/** The latest check saved on this device, in the dashboard's words, or the sample when there is none. */
function loadContent(): DashContent {
  const report = latestReport();
  if (!report) return SAMPLE;
  const v = viewReport(report, language());
  const mark = (text: string) => (v.sample ? `${text}, ${v.sampleWord.toLowerCase()}` : text);
  const ran = v.steps.filter((s) => s.status !== "skipped");
  const names = ran.map((s, i) => (i === 0 ? s.name : s.name.charAt(0).toLowerCase() + s.name.slice(1)));
  return {
    notice: v.sample ? "Latest check shown. It is a sample. Model numbers are measured." : "Latest check shown. Model numbers are measured.",
    title: v.title,
    subtitle: shortHash(v.sha256),
    chips: [
      ...(v.sample ? [v.sampleWord] : []),
      v.type,
      ...(v.ranOnPhone ? ["Ran on this phone"] : []),
      // Only what we know: sent when a server test finished; a failed one may or may not have sent the file.
      v.serverDone ? "Sent to our server with consent" : v.usedServer ? "Server test did not finish" : "Nothing uploaded",
    ],
    which: mark("Latest check"),
    sample: v.sample ? v.sampleWord : null,
    answer: v.answer,
    answerColor: v.answerColor,
    reason: v.reason,
    likelihood: v.likelihood,
    chart: likelihoodLine(v.steps),
    testsRun: String(v.testsRun),
    testsTime: `in ${v.totalSeconds}`,
    testNames: names.length > 0 ? names.join(", ") : "No test ran",
    fingerprintLabel: mark("File fingerprint (SHA-256)"),
    fingerprint: v.sha256 ?? "None. A live check has no file.",
    steps: v.steps.map((s) => ({
      n: s.n,
      name: s.name,
      card: findingWithSample(s, v.sampleWord),
      result: findingWithSample(s, v.sampleWord),
      why: s.why,
      likelihood: s.likelihoodAfter,
      time: s.seconds,
      border: STEP_BORDERS[s.sign],
    })),
    nextStep: v.nextStep,
    stopWhy: v.reason,
  };
}

export default function DashboardPage() {
  const [tab, setTab] = useState<"log" | "parts" | "limits">("log");
  const [content, setContent] = useState<DashContent | null>(null);
  useEffect(() => setContent(loadContent()), []);
  const c = content ?? SAMPLE;
  const ready = content !== null;
  const high = (p: number) => (p >= 0.9 ? { color: ANSWER_COLORS.likely_manipulated } : {});

  const tabStyle = (active: boolean) => ({
    background: "transparent",
    border: 0,
    borderBottom: `2px solid ${active ? "#ffffff" : "transparent"}`,
    color: active ? "#ffffff" : "#9a9aa3",
    padding: "14px 14px 12px",
    fontSize: "14px",
    minHeight: "44px",
  });

  return (
    <WebsiteShell active="dashboard" topNotice={ready ? c.notice : undefined}>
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
            {ready ? c.title : ""}
          </h1>
          <span style={{ color: "#9a9aa3", fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "13px" }}>
            {ready ? c.subtitle : ""}
          </span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {(ready ? c.chips : []).map((label) => (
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
        <section style={{ flex: "1.2 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px" }}>
            <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>Answer</h2>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{ready ? c.which : ""}</span>
          </div>
          <div className="g" style={{ ...glassCard, flex: 1, padding: "4px 18px", display: "flex", flexDirection: "column", visibility: ready ? "visible" : "hidden" }}>
            <div style={{ padding: "16px 0", borderBottom: "1px solid rgba(255,255,255,.07)", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answer</span>
              <span style={{ fontSize: "26px", fontWeight: 500, letterSpacing: "-0.01em", color: c.answerColor }}>
                {c.answer}
              </span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                {c.reason}
              </span>
            </div>
            <div style={{ padding: "16px 0", borderBottom: "1px solid rgba(255,255,255,.07)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood</span>
                <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{formatLikelihood(c.likelihood)}</span>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Started at 0.50</span>
              </div>
              <svg
                viewBox="0 0 150 56"
                role="img"
                aria-label={c.chart.label}
                style={{ width: "150px", height: "56px", flex: "none" }}
              >
                <path d="M4 30H146" stroke="rgba(255,255,255,.12)" strokeDasharray="3 4" />
                <path d={c.chart.fill} fill="rgba(255,194,26,.14)" />
                <path d={c.chart.line} fill="none" stroke="#FFCB3D" strokeWidth="2" strokeLinejoin="round" />
                <circle cx={c.chart.end.x} cy={c.chart.end.y} r="4" fill="#FFCB3D" />
              </svg>
            </div>
            <div style={{ padding: "16px 0", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Tests run</span>
              <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
                {c.testsRun} <span style={{ fontSize: "14px", color: "#9a9aa3", fontWeight: 400 }}>{c.testsTime}</span>
              </span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                {c.testNames}
              </span>
            </div>
          </div>
        </section>

        <section style={{ flex: "1.2 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px" }}>
            <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>Photo model</h2>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Measured 22 Dec 2026</span>
          </div>
          <div className="g" style={{ ...glassCard, flex: 1, padding: "4px 18px", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "16px 0", borderBottom: "1px solid rgba(255,255,255,.07)", display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Original photos</span>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px" }}>
                <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>90%</span>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Open model before tuning: 73%</span>
              </div>
              <div aria-hidden="true" style={{ height: "4px", borderRadius: "2px", background: "rgba(255,255,255,.08)" }}>
                <div style={{ width: "90%", height: "4px", borderRadius: "2px", background: "#0BEBE9" }} />
              </div>
            </div>
            <div style={{ padding: "16px 0", borderBottom: "1px solid rgba(255,255,255,.07)", display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Light compression</span>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px" }}>
                <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>88%</span>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Before tuning: 67%</span>
              </div>
              <div aria-hidden="true" style={{ height: "4px", borderRadius: "2px", background: "rgba(255,255,255,.08)" }}>
                <div style={{ width: "88%", height: "4px", borderRadius: "2px", background: "#0BEBE9" }} />
              </div>
            </div>
            <div style={{ padding: "16px 0", display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Heavy compression</span>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px" }}>
                <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>76%</span>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Before tuning: 53%</span>
              </div>
              <div aria-hidden="true" style={{ height: "4px", borderRadius: "2px", background: "rgba(255,255,255,.08)" }}>
                <div style={{ width: "76%", height: "4px", borderRadius: "2px", background: "#FFC940" }} />
              </div>
            </div>
          </div>
        </section>

        <section style={{ flex: "1 1 280px", minWidth: 0, display: "flex", flexDirection: "column", gap: "12px" }}>
          <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 500 }}>Other info</h2>
          <div className="g" style={{ ...glassCard, padding: "16px 18px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{ready ? c.fingerprintLabel : ""}</span>
            <span style={{ fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "15px", fontWeight: 500, overflowWrap: "anywhere" }}>
              {ready ? c.fingerprint : ""}
            </span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
              Shows whether the file changed. The file is not kept.
            </span>
          </div>
          <div
            className="g"
            style={{
              flex: 1,
              position: "relative",
              overflow: "hidden",
              borderRadius: "16px",
              border: "1px solid rgba(255,255,255,.2)",
              background: "radial-gradient(120% 90% at 85% 0%, rgba(255,194,26,.42), rgba(255,194,26,0) 60%), rgba(255,255,255,.05)",
              backdropFilter: "blur(22px) saturate(140%)",
              WebkitBackdropFilter: "blur(22px) saturate(140%)",
              boxShadow: "0 0 40px rgba(255,194,26,.12), inset 0 1px 0 rgba(255,255,255,.14)",
              padding: "18px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              justifyContent: "flex-end",
              minHeight: "170px",
            }}
          >
            <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: "999px", border: "1px solid rgba(255,255,255,.3)", fontSize: "12px", marginBottom: "auto" }}>
              Not built yet
            </span>
            <span style={{ fontSize: "18px", fontWeight: 500 }}>Check a person</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              Send a link. On the call, ask for a head turn and a hand across the face.
            </span>
            <Link
              className="cta"
              href="/check-person"
              style={{
                alignSelf: "flex-start",
                marginTop: "4px",
                padding: "12px 18px",
                borderRadius: "999px",
                background: "#ffffff",
                color: "#070707",
                fontWeight: 500,
                fontSize: "13px",
              }}
            >
              Send a link
            </Link>
          </div>
        </section>
      </div>

      <section
        style={{
          borderRadius: "20px",
          background: "rgba(255,255,255,.045)",
          border: "1px solid rgba(255,255,255,.12)",
          backdropFilter: "blur(22px) saturate(140%)",
          WebkitBackdropFilter: "blur(22px) saturate(140%)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
          padding: "8px 22px 22px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
          <button type="button" className="tab" onClick={() => setTab("log")} aria-pressed={tab === "log"} style={tabStyle(tab === "log")}>
            Step log
          </button>
          <button type="button" className="tab" onClick={() => setTab("parts")} aria-pressed={tab === "parts"} style={tabStyle(tab === "parts")}>
            What is built
          </button>
          <button type="button" className="tab" onClick={() => setTab("limits")} aria-pressed={tab === "limits"} style={tabStyle(tab === "limits")}>
            Limits
          </button>
        </div>

        <div style={{ display: tab === "log" ? "flex" : "none", flexDirection: "column", gap: "20px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "10px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 500 }}>How the agent reached this answer</h3>
            {ready && c.sample ? <span style={{ fontSize: "13px", color: "#9a9aa3" }}>{c.sample}</span> : null}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", visibility: ready ? "visible" : "hidden" }}>
            {c.steps.map((step) => (
              <div key={step.n} className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: `3px solid ${step.border}`, paddingTop: "12px" }}>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{step.name}</span>
                <span style={{ fontWeight: 500 }}>{step.card}</span>
              </div>
            ))}
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #ffffff", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step</span>
              <span style={{ fontWeight: 500 }}>{c.nextStep}</span>
            </div>
          </div>
          <div style={{ overflowX: "auto", borderRadius: "14px", border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.03)" }}>
            <table className="t" style={{ minWidth: "720px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "8%" }}>Step</th>
                  <th scope="col" style={{ width: "18%" }}>Test</th>
                  <th scope="col" style={{ width: "26%" }}>Result</th>
                  <th scope="col" style={{ width: "26%" }}>Why the agent ran it</th>
                  <th scope="col" style={{ width: "12%" }}>Likelihood</th>
                  <th scope="col" style={{ width: "10%" }}>Time</th>
                </tr>
              </thead>
              <tbody style={{ visibility: ready ? "visible" : "hidden" }}>
                {c.steps.map((step) => (
                  <tr key={step.n}>
                    <td style={{ color: "#9a9aa3" }}>{step.n}</td>
                    <th scope="row">{step.name}</th>
                    <td>{step.result}</td>
                    <td style={{ color: "#c9c9cf" }}>{step.why}</td>
                    <td style={{ fontVariantNumeric: "tabular-nums", ...high(step.likelihood) }}>{formatLikelihood(step.likelihood)}</td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>{step.time}</td>
                  </tr>
                ))}
                <tr>
                  <td style={{ color: "#9a9aa3" }}>{c.steps.length + 1}</td>
                  <th scope="row">Stop</th>
                  <td style={{ color: c.answerColor }}>{c.answer}</td>
                  <td style={{ color: "#c9c9cf" }}>{c.stopWhy}</td>
                  <td style={{ fontVariantNumeric: "tabular-nums", ...high(c.likelihood) }}>{formatLikelihood(c.likelihood)}</td>
                  <td><br /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: tab === "parts" ? "flex" : "none", flexDirection: "column", gap: "16px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 500 }}>What works today</h3>
          <div style={{ overflowX: "auto", borderRadius: "14px", border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.03)" }}>
            <table className="t" style={{ minWidth: "640px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "30%" }}>Part</th>
                  <th scope="col" style={{ width: "22%" }}>Status</th>
                  <th scope="col" style={{ width: "48%" }}>Note</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Photo model</th>
                  <td style={{ color: "#0BEBE9" }}>Ready</td>
                  <td style={{ color: "#c9c9cf" }}>Tuned and calibrated</td>
                </tr>
                <tr>
                  <th scope="row">Agent and evidence engine</th>
                  <td style={{ color: "#0BEBE9" }}>Ready</td>
                  <td style={{ color: "#c9c9cf" }}>Limits are starting guesses, not yet fitted on our recordings</td>
                </tr>
                <tr>
                  <th scope="row">Photo test in the browser</th>
                  <td style={{ color: "#FFC940" }}>Works on desktop</td>
                  <td style={{ color: "#c9c9cf" }}>Not yet tried on a phone</td>
                </tr>
                <tr>
                  <th scope="row">Model server</th>
                  <td style={{ color: "#FFC940" }}>Running</td>
                  <td style={{ color: "#c9c9cf" }}>Voice takes 6 to 8 s per clip on the laptop</td>
                </tr>
                <tr>
                  <th scope="row">Voice model</th>
                  <td style={{ color: "#FFC940" }}>Not connected</td>
                  <td style={{ color: "#c9c9cf" }}>Run once on 100 clips</td>
                </tr>
                <tr>
                  <th scope="row">Face-swap model</th>
                  <td style={{ color: "#FFC940" }}>Not trustworthy yet</td>
                  <td style={{ color: "#c9c9cf" }}>Flagged 8 of 12 real faces. Weak sign only until tuned</td>
                </tr>
                <tr>
                  <th scope="row">Live check</th>
                  <td style={{ color: "#9a9aa3" }}>Not started</td>
                  <td><br /></td>
                </tr>
                <tr>
                  <th scope="row">Android pop-up</th>
                  <td style={{ color: "#9a9aa3" }}>Not started</td>
                  <td><br /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: tab === "limits" ? "flex" : "none", flexDirection: "column", gap: "16px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 500 }}>What this cannot tell you</h3>
          <ul style={{ margin: 0, paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "10px", color: "#c9c9cf", maxWidth: "68ch" }}>
            <li>No test can prove a photo, voice or caller is real. The best answer is &quot;No sign of manipulation found&quot;.</li>
            <li>The model numbers come from everyday scenes, not faces, and the compression was simulated. Expect lower numbers on real-world files.</li>
            <li>The photo model finds fully AI-made images. It is not a face-swap detector.</li>
            <li>A caller result is separate. A real human voice can still be a scammer.</li>
            <li>The report is a first assessment, not legal proof.</li>
          </ul>
        </div>
      </section>
    </WebsiteShell>
  );
}
