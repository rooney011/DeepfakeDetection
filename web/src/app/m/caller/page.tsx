"use client";

import { MobileShell } from "@/components/MobileShell";
import { CALLER_ANSWER_COLOURS, CALLER_ANSWER_WORDS, SECRET_ITEMS, useCallerCheck } from "@/lib/caller";
import { Fragment } from "react";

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
  // The engine's caller rules (checkCaller). Kept in memory only: never saved, never merged with a fake check.
  const { answers, picked, view, answer: setAnswer, togglePick } = useCallerCheck();
  const { result } = view;

  const answer = result ? CALLER_ANSWER_WORDS[result.answer] : "Answer the three questions";
  const reasons = result ? view.reasons : [view.needsPick ? "Pick what they asked for." : "The result appears here."];
  const answerColor = CALLER_ANSWER_COLOURS[result ? result.answer : "none"];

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
            const q = i as 0 | 1 | 2;
            const v = answers[q];
            return (
              <Fragment key={text}>
              <div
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
                  onClick={() => setAnswer(q, "yes")}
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
                  onClick={() => setAnswer(q, "no")}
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
              {q === 0 && v === "yes" && (
                // Each of these has its own reason in the engine, so the user says which.
                // Only whether they asked: never what the code, card or PIN is (rule 5).
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "10px",
                    padding: "12px 0",
                    borderBottom: "1px solid rgba(255,255,255,.08)",
                  }}
                >
                  <span style={{ flex: "1 1 100%", fontSize: "14px" }}>Which did they ask for?</span>
                  {SECRET_ITEMS.map((item) => {
                    const on = picked.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="cta"
                        onClick={() => togglePick(item.id)}
                        aria-pressed={on}
                        style={{
                          minWidth: "54px",
                          height: "44px",
                          padding: "0 16px",
                          borderRadius: "999px",
                          border: "1px solid rgba(255,255,255,.25)",
                          background: on ? "#ffffff" : "rgba(255,255,255,.06)",
                          color: on ? "#070707" : "#f4f4f5",
                          fontSize: "13px",
                          fontWeight: 500,
                          flex: "none",
                        }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
              </Fragment>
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
          {reasons.map((reason) => (
            <span key={reason} style={{ fontSize: "13px", color: "#c9c9cf" }}>{reason}</span>
          ))}
          <span
            style={{
              display: view.bankWarning ? "block" : "none",
              padding: "8px 12px",
              borderRadius: "12px",
              border: "1px dashed rgba(255,201,64,.55)",
              color: "#FFC940",
              fontSize: "12px",
            }}
          >
            Warning: {view.bankWarning}
          </span>
        </div>

        <div style={mobileCard}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step, always</span>
          <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            {result ? result.nextStep : "Hang up and call the number printed on your card"}
          </span>
        </div>
      </main>
    </MobileShell>
  );
}
