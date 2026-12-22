"use client";

import { MobileShell } from "@/components/MobileShell";
import { useState } from "react";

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

const texts = [
  "Did they ask for an OTP, CVV, PIN, card number, or to install an app?",
  "Do their details match your own bank app?",
  "Do they say they are a bank, from a number not starting with 1600?",
];

export default function MobileCallerPage() {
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
    <MobileShell active="caller">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <span aria-hidden="true" style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#FFC21A", boxShadow: "0 0 16px rgba(255,194,26,.8)", flex: "none" }} />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            Check a caller
          </h1>
        </div>

        <div style={{ ...mobileCard, gap: "2px", padding: "6px 16px 14px" }}>
          {texts.map((text, i) => {
            const v = answers[i];
            return (
              <div
                key={text}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "12px 0",
                  borderBottom: "1px solid rgba(255,255,255,.08)",
                }}
              >
                <span style={{ flex: 1, fontSize: "14px" }}>{text}</span>
                <button
                  type="button"
                  className="cta"
                  onClick={() => setAnswers((prev) => ({ ...prev, [i]: "yes" }))}
                  aria-pressed={v === "yes"}
                  style={{
                    width: "54px",
                    height: "44px",
                    borderRadius: "999px",
                    border: "1px solid rgba(255,255,255,.25)",
                    background: v === "yes" ? "#ffffff" : "rgba(255,255,255,.06)",
                    color: v === "yes" ? "#070707" : "#f4f4f5",
                    fontSize: "13px",
                    fontWeight: 500,
                    flex: "none",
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
                    width: "54px",
                    height: "44px",
                    borderRadius: "999px",
                    border: "1px solid rgba(255,255,255,.25)",
                    background: v === "no" ? "#ffffff" : "rgba(255,255,255,.06)",
                    color: v === "no" ? "#070707" : "#f4f4f5",
                    fontSize: "13px",
                    fontWeight: 500,
                    flex: "none",
                  }}
                >
                  No
                </button>
              </div>
            );
          })}
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
            We never ask for your card number, OTP, CVV or PIN.
          </span>
        </div>

        <div className="g" style={{ ...mobileCard, gap: "6px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Caller result</span>
          <span style={{ fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", color: answerColor }}>
            {answer}
          </span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{reason}</span>
          <span
            style={{
              display: answers[2] === "yes" ? "block" : "none",
              padding: "8px 12px",
              borderRadius: "12px",
              border: "1px dashed rgba(255,201,64,.55)",
              color: "#FFC940",
              fontSize: "12px",
            }}
          >
            Warning: banks had to move service calls to 1600 numbers by 1 January 2026.
          </span>
        </div>

        <div style={mobileCard}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step, always</span>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            Hang up and call the number printed on your card
          </span>
        </div>
      </main>
    </MobileShell>
  );
}
