"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { formatLikelihood, formatWhen, shortHash, viewReport } from "@/lib/fileReportView";
import { listReports } from "@/lib/reports";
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
  padding: "18px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "10px",
};

type Filter = "All" | "Photo" | "Voice" | "Video";

interface CheckRow {
  key: string;
  /** The report page for a saved check; null for the fixed sample rows. */
  href: string | null;
  file: string;
  when: string;
  type: string;
  answer: string;
  answerColor: string;
  sample: boolean;
  likelihood: string;
  nextStep: string;
  fingerprint: string;
}

/** Shown until this device has checks of its own. Every row is a sample. */
const SAMPLE_ROWS: CheckRow[] = [
  { key: "s1", href: null, file: "forwarded_photo.jpg", when: "Today, 18:42", type: "Photo", answer: "Likely manipulated", answerColor: "#FFCB3D", sample: true, likelihood: "0.94", nextStep: "Ask the sender for the original file", fingerprint: "9f2c41d8…b07e3a15" },
  { key: "s2", href: null, file: "family_group.jpg", when: "Today, 17:05", type: "Photo", answer: "No sign of manipulation found", answerColor: "#0BEBE9", sample: true, likelihood: "0.06", nextStep: "", fingerprint: "41ab07c2…e19d55f0" },
  { key: "s3", href: null, file: "profile_pic.png", when: "Today, 15:31", type: "Photo", answer: "Inconclusive", answerColor: "#f4f4f5", sample: true, likelihood: "0.62", nextStep: "A face is present. Allow the server test", fingerprint: "c7730e9a…08b2d4c1" },
  { key: "s4", href: null, file: "voice_note.ogg", when: "Today, 12:18", type: "Voice", answer: "Inconclusive", answerColor: "#f4f4f5", sample: true, likelihood: "0.50", nextStep: "Voice model is not connected yet", fingerprint: "5d02b6f1…a93c7e24" },
];

/** This device's saved checks: answers and fingerprints only. File names and files are never kept. */
function savedRows(): CheckRow[] {
  const lang = language();
  return listReports().map((report) => {
    const v = viewReport(report, lang);
    return {
      key: v.id,
      href: `/reports?id=${encodeURIComponent(v.id)}`,
      file: "Open report",
      when: formatWhen(v.createdAt),
      type: v.type,
      answer: v.sample ? `${v.answer} (${v.sampleWord})` : v.answer,
      answerColor: v.answerColor,
      sample: v.sample,
      likelihood: formatLikelihood(v.likelihood),
      nextStep: v.nextStep,
      fingerprint: v.sha256 ? shortHash(v.sha256) : "None",
    };
  });
}

const COUNT_WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

export default function ChecksPage() {
  // null: not read yet. The sample rows show only when this device has no saved check.
  const [saved, setSaved] = useState<CheckRow[] | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  useEffect(() => setSaved(savedRows()), []);
  const usingSample = saved !== null && saved.length === 0;
  const all = saved === null ? [] : usingSample ? SAMPLE_ROWS : saved;
  const rows = filter === "All" ? all : all.filter((row) => row.type === filter);
  const samples = rows.filter((row) => row.sample).length;
  const anySample = all.some((row) => row.sample);
  const sampleNote =
    samples === 0
      ? "None are samples"
      : samples === 1 && rows.length === 1
        ? "It is a sample"
        : samples === rows.length
          ? `All ${COUNT_WORDS[rows.length] ?? String(rows.length)} are samples`
          : `${samples} of ${rows.length} are samples`;
  const allSample = all.length > 0 && all.every((row) => row.sample);
  const notice = allSample ? "Every row on this page is a sample." : anySample ? "Rows marked Sample are samples." : undefined;
  const filterStyle = (active: boolean) =>
    active
      ? { padding: "10px 18px", borderRadius: "999px", border: "1px solid rgba(255,255,255,.4)", background: "rgba(255,255,255,.14)", color: "#f4f4f5", fontSize: "13px" }
      : { padding: "10px 18px", borderRadius: "999px", border: "1px solid rgba(255,255,255,.14)", background: "rgba(255,255,255,.05)", color: "#f4f4f5", fontSize: "13px" };

  return (
    <WebsiteShell active="checks" topNotice={notice}>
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
            Checks
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>Past answers on this device</span>
        </div>
        {anySample ? (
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
              Sample
            </span>
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 200px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Checks shown</span>
          <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>{saved === null ? "" : rows.length}</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{saved === null ? "" : sampleNote}</span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 200px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Files kept</span>
          <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>0</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Only the answer and the fingerprint are saved</span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 200px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Phone numbers logged</span>
          <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>0</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Caller checks are never listed here</span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
        {(["All", "Photo", "Voice", "Video"] as const).map((option) => (
          <Link
            key={option}
            className="chip"
            href="#top"
            aria-current={filter === option ? "true" : undefined}
            onClick={(event) => {
              event.preventDefault();
              setFilter(option);
            }}
            style={filterStyle(filter === option)}
          >
            {option}
          </Link>
        ))}
      </div>

      <div style={{ overflowX: "auto", borderRadius: "14px", border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.03)" }}>
        <table className="t" style={{ minWidth: "980px" }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "18%" }}>{usingSample ? "File" : "Report"}</th>
              <th scope="col" style={{ width: "12%" }}>When</th>
              <th scope="col" style={{ width: "8%" }}>Type</th>
              <th scope="col" style={{ width: "20%" }}>Answer</th>
              <th scope="col" style={{ width: "10%" }}>Likelihood</th>
              <th scope="col" style={{ width: "20%" }}>Next step</th>
              <th scope="col" style={{ width: "12%" }}>Fingerprint</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.href ? <Link href={row.href}>{row.file}</Link> : row.file}</th>
                <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>{row.when}</td>
                <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>{row.type}</td>
                <td style={{ color: row.answerColor, fontVariantNumeric: "tabular-nums" }}>{row.answer}</td>
                <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>{row.likelihood}</td>
                <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>{row.nextStep || <br />}</td>
                <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>{row.fingerprint}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WebsiteShell>
  );
}
