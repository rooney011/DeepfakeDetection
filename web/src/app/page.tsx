"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import Link from "next/link";
import { useState } from "react";

const glassCard = {
  borderRadius: "16px",
  background: "rgba(255,255,255,.045)",
  border: "1px solid rgba(255,255,255,.12)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
} as const;

export default function DashboardPage() {
  const [tab, setTab] = useState<"log" | "parts" | "limits">("log");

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
    <WebsiteShell active="dashboard" topNotice="Sample check shown. Model numbers are measured.">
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
            Photo check
          </h1>
          <span style={{ color: "#9a9aa3", fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "13px" }}>
            forwarded_photo.jpg
          </span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {["Sample", "Photo", "Ran on this phone", "Nothing uploaded"].map((label) => (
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
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Sample check</span>
          </div>
          <div className="g" style={{ ...glassCard, flex: 1, padding: "4px 18px", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "16px 0", borderBottom: "1px solid rgba(255,255,255,.07)", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answer</span>
              <span style={{ fontSize: "26px", fontWeight: 500, letterSpacing: "-0.01em", color: "#FFCB3D" }}>
                Likely manipulated
              </span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                Likelihood is 0.90 or more, and a second test agrees.
              </span>
            </div>
            <div style={{ padding: "16px 0", borderBottom: "1px solid rgba(255,255,255,.07)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood</span>
                <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>0.94</span>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Started at 0.50</span>
              </div>
              <svg
                viewBox="0 0 150 56"
                role="img"
                aria-label="Likelihood rose from 0.50 to 0.94 after the photo test and stayed there"
                style={{ width: "150px", height: "56px", flex: "none" }}
              >
                <path d="M4 30H146" stroke="rgba(255,255,255,.12)" strokeDasharray="3 4" />
                <path d="M4 30H50L62 8H140V52H4z" fill="rgba(255,194,26,.14)" />
                <path d="M4 30H50L62 8H140" fill="none" stroke="#FFCB3D" strokeWidth="2" strokeLinejoin="round" />
                <circle cx="140" cy="8" r="4" fill="#FFCB3D" />
              </svg>
            </div>
            <div style={{ padding: "16px 0", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Tests run</span>
              <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
                3 <span style={{ fontSize: "14px", color: "#9a9aa3", fontWeight: 400 }}>in 2.1 s</span>
              </span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                Quality check, photo test, stability test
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
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>File fingerprint (SHA-256), sample</span>
            <span style={{ fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "15px", fontWeight: 500, overflowWrap: "anywhere" }}>
              9f2c41d8…b07e3a15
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
            <span style={{ fontSize: "13px", color: "#9a9aa3" }}>Sample</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px" }}>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #6f6f78", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Quality check</span>
              <span style={{ fontWeight: 500 }}>Clear enough to test</span>
            </div>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #FFC21A", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Photo test</span>
              <span style={{ fontWeight: 500 }}>0.96 chance of AI-made</span>
            </div>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #FFC940", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Stability test</span>
              <span style={{ fontWeight: 500 }}>0.91, the sign held</span>
            </div>
            <div className="s" style={{ flex: "1 1 170px", display: "flex", flexDirection: "column", gap: "8px", borderTop: "3px solid #ffffff", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step</span>
              <span style={{ fontWeight: 500 }}>Ask the sender for the original file</span>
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
              <tbody>
                <tr>
                  <td style={{ color: "#9a9aa3" }}>1</td>
                  <th scope="row">Quality check</th>
                  <td>Clear enough to test</td>
                  <td style={{ color: "#c9c9cf" }}>A blurry photo cannot be judged</td>
                  <td style={{ fontVariantNumeric: "tabular-nums" }}>0.50</td>
                  <td style={{ fontVariantNumeric: "tabular-nums" }}>0.2 s</td>
                </tr>
                <tr>
                  <td style={{ color: "#9a9aa3" }}>2</td>
                  <th scope="row">Photo test</th>
                  <td>0.96 chance of AI-made</td>
                  <td style={{ color: "#c9c9cf" }}>The most useful test left</td>
                  <td style={{ fontVariantNumeric: "tabular-nums", color: "#FFCB3D" }}>0.94</td>
                  <td style={{ fontVariantNumeric: "tabular-nums" }}>1.4 s</td>
                </tr>
                <tr>
                  <td style={{ color: "#9a9aa3" }}>3</td>
                  <th scope="row">Stability test</th>
                  <td>0.91 after a small change</td>
                  <td style={{ color: "#c9c9cf" }}>A second test must agree</td>
                  <td style={{ fontVariantNumeric: "tabular-nums", color: "#FFCB3D" }}>0.94</td>
                  <td style={{ fontVariantNumeric: "tabular-nums" }}>0.5 s</td>
                </tr>
                <tr>
                  <td style={{ color: "#9a9aa3" }}>4</td>
                  <th scope="row">Stop</th>
                  <td style={{ color: "#FFCB3D" }}>Likely manipulated</td>
                  <td style={{ color: "#c9c9cf" }}>A rule gave an answer</td>
                  <td style={{ fontVariantNumeric: "tabular-nums", color: "#FFCB3D" }}>0.94</td>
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
