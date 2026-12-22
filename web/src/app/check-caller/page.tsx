"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { useState } from "react";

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

const texts = [
  "Did they ask for an OTP, CVV, PIN, card number, or to install an app?",
  "Do their details match what your own bank app shows?",
  "Do they say they are a bank, from a number that does not start with 1600?",
];

export default function CheckCallerPage() {
  const [answers, setAnswers] = useState<Record<number, "yes" | "no" | undefined>>({});

  let answer = "Answer the three questions";
  let reason = "The result appears here.";
  let answerColor = "#9a9aa3";

  if (answers[0] === "yes") {
    answer = "Likely a scam";
    reason = "They asked for a secret code, a card number or an app.";
    answerColor = "#FFCB3D";
  } else if (answers[1] === "no") {
    answer = "Likely a scam";
    reason = "Their details do not match your own bank app.";
    answerColor = "#FFCB3D";
  } else if (answers[0] && answers[1] && answers[2]) {
    answer = "Cannot confirm this caller";
    reason = "Correct details prove nothing. Some scammers already know them.";
    answerColor = "#f4f4f5";
  }

  return (
    <WebsiteShell active="check-caller">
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
            Check a caller
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>
            Separate from the fake check. A real voice can still be a scammer.
          </span>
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
            Works on this page
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "2 1 440px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...glassCard, gap: "4px" }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Three questions</span>
            {texts.map((text, i) => {
              const v = answers[i];
              return (
                <div
                  key={text}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "16px",
                    padding: "18px 0",
                    borderBottom: "1px solid rgba(255,255,255,.07)",
                  }}
                >
                  <span style={{ flex: "1 1 280px", fontSize: "15px" }}>{text}</span>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="cta"
                      onClick={() => setAnswers((prev) => ({ ...prev, [i]: "yes" }))}
                      aria-pressed={v === "yes"}
                      style={{
                        minWidth: "72px",
                        minHeight: "44px",
                        borderRadius: "999px",
                        border: "1px solid rgba(255,255,255,.25)",
                        background: v === "yes" ? "#ffffff" : "rgba(255,255,255,.06)",
                        color: v === "yes" ? "#070707" : "#f4f4f5",
                        fontSize: "14px",
                        fontWeight: 500,
                      }}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      className="cta"
                      onClick={() => setAnswers((prev) => ({ ...prev, [i]: "no" }))}
                      aria-pressed={v === "no"}
                      style={{
                        minWidth: "72px",
                        minHeight: "44px",
                        borderRadius: "999px",
                        border: "1px solid rgba(255,255,255,.25)",
                        background: v === "no" ? "#ffffff" : "rgba(255,255,255,.06)",
                        color: v === "no" ? "#070707" : "#f4f4f5",
                        fontSize: "14px",
                        fontWeight: 500,
                      }}
                    >
                      No
                    </button>
                  </div>
                </div>
              );
            })}
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              We never ask for your card number, OTP, CVV, PIN or credit limit.
            </span>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              These add a warning
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              They ask for money, ask you to open a link, tell you to stay on the call, or say they are the police.
            </span>
          </div>
        </div>

        <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Caller result</span>
            <span style={{ fontSize: "26px", fontWeight: 500, letterSpacing: "-0.01em", color: answerColor }}>
              {answer}
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{reason}</span>
            <div
              style={{
                display: answers[2] === "yes" ? "flex" : "none",
                flexDirection: "column",
                gap: "4px",
                padding: "12px 14px",
                borderRadius: "12px",
                border: "1px dashed rgba(255,201,64,.55)",
                color: "#FFC940",
                fontSize: "13px",
              }}
            >
              <span style={{ fontWeight: 500 }}>Warning</span>
              <span>
                Commercial banks had to move service calls to numbers starting with 1600 by 1 January 2026.
              </span>
            </div>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step, always</span>
            <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Hang up and call the number printed on your card
            </span>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              On your phone
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              Android 10 or newer: a small window can appear when an unknown number calls. Not built yet.
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              iPhone: open this page yourself during the call.
            </span>
          </div>
        </div>
      </div>
    </WebsiteShell>
  );
}
