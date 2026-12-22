"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { Fragment } from "react";
import { CALLER_ANSWER_COLOURS, CALLER_ANSWER_WORDS, SECRET_ITEMS, useCallerCheck } from "@/lib/caller";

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
  // The engine's caller rules (checkCaller). Kept in memory only: never saved, never merged with a fake check.
  const { answers, picked, view, answer: setAnswer, togglePick } = useCallerCheck();
  const { result } = view;

  const answer = result ? CALLER_ANSWER_WORDS[result.answer] : "Answer the three questions";
  const reasons = result ? view.reasons : [view.needsPick ? "Pick what they asked for." : "The result appears here."];
  const answerColor = CALLER_ANSWER_COLOURS[result ? result.answer : "none"];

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
              const q = i as 0 | 1 | 2;
              const v = answers[q];
              return (
                <Fragment key={text}>
                <div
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
                      onClick={() => setAnswer(q, "yes")}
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
                      onClick={() => setAnswer(q, "no")}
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
                {q === 0 && v === "yes" && (
                  // Each of these has its own reason in the engine, so the user says which.
                  // Only whether they asked: never what the code, card or PIN is (rule 5).
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: "16px",
                      padding: "18px 0",
                      borderBottom: "1px solid rgba(255,255,255,.07)",
                    }}
                  >
                    <span style={{ flex: "1 1 280px", fontSize: "15px" }}>Which did they ask for?</span>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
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
                              minWidth: "72px",
                              minHeight: "44px",
                              padding: "0 16px",
                              borderRadius: "999px",
                              border: "1px solid rgba(255,255,255,.25)",
                              background: on ? "#ffffff" : "rgba(255,255,255,.06)",
                              color: on ? "#070707" : "#f4f4f5",
                              fontSize: "14px",
                              fontWeight: 500,
                            }}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                </Fragment>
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
            {reasons.map((reason) => (
              <span key={reason} style={{ fontSize: "13px", color: "#c9c9cf" }}>{reason}</span>
            ))}
            <div
              style={{
                display: view.bankWarning ? "flex" : "none",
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
              <span>{view.bankWarning}</span>
            </div>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step, always</span>
            <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              {result ? result.nextStep : "Hang up and call the number printed on your card"}
            </span>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              On your phone
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              Android 10 or newer: a small window can appear when an unknown number calls. Not yet tried on a phone.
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
