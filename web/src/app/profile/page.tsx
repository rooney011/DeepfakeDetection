"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { ANSWER_COLORS } from "@/lib/fileReportView";
import { checkCounts, DEFAULT_NAME, NAME_MAX, profileName, setProfileName, type CheckCounts } from "@/lib/profile";
import { ANSWER_LABELS } from "@dfd/engine";
import Link from "next/link";
import { useEffect, useState } from "react";

// A profile on this device only: there are no accounts, no login, no email and no photo. The counts come from the
// checks saved on this device (src/lib/reports.ts), never from anywhere else.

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

const textInput = {
  flex: "1 1 220px",
  minWidth: 0,
  height: "44px",
  boxSizing: "border-box" as const,
  padding: "0 14px",
  borderRadius: "12px",
  background: "rgba(255,255,255,.05)",
  border: "1px solid rgba(255,255,255,.12)",
  color: "#f4f4f5",
  font: "inherit",
};

const row = { display: "flex", flexDirection: "column" as const, gap: "4px", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" };
const ANSWERS = ["likely_manipulated", "no_sign_found", "inconclusive"] as const;

export default function ProfilePage() {
  const [draft, setDraft] = useState(DEFAULT_NAME);
  const [note, setNote] = useState<string | null>(null);
  const [counts, setCounts] = useState<CheckCounts | null>(null);
  useEffect(() => {
    setDraft(profileName());
    setCounts(checkCounts());
  }, []);

  const save = () => {
    const typed = draft.trim();
    const saved = setProfileName(typed);
    const now = profileName();
    setDraft(now);
    setNote(
      !saved
        ? "This browser blocks storage for this site, so the name was not saved."
        : typed
          ? "Saved on this device."
          : `The name is empty, so it is ${DEFAULT_NAME} again.`,
    );
  };

  return (
    <WebsiteShell active="profile">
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
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>Profile</h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>Saved on this device only. There is no account and nothing is sent.</span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "flex-start" }}>
        <div style={{ ...glassCard, gap: 0, flex: "1 1 380px", minWidth: 0 }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>You</span>
          <div style={{ ...row, gap: "10px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label htmlFor="p-name" style={{ fontWeight: 500 }}>Name</label>
              <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Shown in the menu on this device. Leave it empty to use {DEFAULT_NAME}.</span>
            </div>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
              style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}
            >
              <input
                id="p-name"
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={NAME_MAX}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setNote(null);
                }}
                style={textInput}
              />
              <button type="submit" className="chip" style={pillButton}>
                Save
              </button>
            </form>
            {note ? (
              <span role="status" style={{ fontSize: "13px", color: "#c9c9cf" }}>
                {note}
              </span>
            ) : null}
          </div>
          <div style={{ ...row, borderBottom: 0 }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Team</span>
            <span style={{ fontWeight: 500 }}>Heart Pirates</span>
          </div>
        </div>

        <div style={{ ...glassCard, gap: 0, flex: "1 1 380px", minWidth: 0 }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Checks saved on this device</span>
          <div style={row}>
            <span style={{ fontSize: "26px", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{counts ? counts.total : ""}</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              {counts === null
                ? "Reading this device…"
                : counts.total === 0
                  ? "None yet. Finished checks are kept here: answers and fingerprints only, never the files."
                  : counts.samples > 0
                    ? `Answers and fingerprints only, never the files. ${counts.samples} of them ${counts.samples === 1 ? "is a sample" : "are samples"}.`
                    : "Answers and fingerprints only, never the files."}
            </span>
          </div>
          {ANSWERS.map((answer) => (
            <div key={answer} style={{ ...row, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
              <span style={{ color: ANSWER_COLORS[answer] }}>{ANSWER_LABELS[answer]}</span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>{counts ? counts.byAnswer[answer] : ""}</span>
            </div>
          ))}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", paddingTop: "14px" }}>
            <Link href="/checks" className="chip" style={pillButton}>
              Open Checks
            </Link>
            <Link href="/settings" className="chip" style={pillButton}>
              Open Settings
            </Link>
          </div>
        </div>
      </div>
    </WebsiteShell>
  );
}
