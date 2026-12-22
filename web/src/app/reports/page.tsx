"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
import { fileReportRows, reportFromAddress, type FileReportContent } from "@/lib/fileReportRows";
import { downloadReportPdf } from "@/lib/reportPdf";
import { language, setLanguage } from "@/lib/settings";
import type { Lang, Report } from "@dfd/engine";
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

/** Shown until this device has a report of its own. Every value in it is a sample. */
const SAMPLE: FileReportContent = {
  id: null,
  sample: "Sample",
  rows: [
    { label: "Answer", value: "Likely manipulated", color: "#FFCB3D" },
    { label: "Likelihood", value: "0.94", color: "#f4f4f5" },
    { label: "File", value: "forwarded_photo.jpg", color: "#f4f4f5" },
    { label: "Checked", value: "22 Dec 2026, 18:42 on this phone", color: "#f4f4f5" },
    { label: "Step 1", value: "Quality check: clear enough to test", color: "#f4f4f5" },
    { label: "Step 2", value: "Photo test: 0.96 chance of AI-made", color: "#f4f4f5" },
    { label: "Step 3", value: "Stability test: 0.91 after a small change, so the sign held", color: "#f4f4f5" },
    { label: "Next step", value: "Ask the sender for the original file", color: "#f4f4f5" },
  ],
  sha256: "9f2c41d8…b07e3a15",
};

/** The report languages. Telugu and Hindi are drafts until a speaker on the team checks them. */
const LANGUAGES: { lang: Lang; name: string; status: string }[] = [
  { lang: "en", name: "English", status: "Ready" },
  { lang: "te", name: "Telugu", status: "Draft" },
  { lang: "hi", name: "Hindi", status: "Draft" },
];

export default function ReportsPage() {
  // undefined: not read yet; null: this device has no report, so the sample shows.
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    setLang(language());
    setReport(reportFromAddress() ?? null);
  }, []);
  const content = report === undefined ? null : report === null ? SAMPLE : fileReportRows(report, lang);
  const reportRows = content?.rows ?? [];
  const chooseLanguage = (next: Lang) => {
    setLanguage(next);
    setLang(next);
  };
  // The PDF is made on this device from the open report, in English: the standard PDF fonts cannot draw Telugu or
  // Hindi. Only a real report gets one; the sample shown before the first check does not.
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const downloadPdf = () => {
    if (!report) return;
    try {
      downloadReportPdf(fileReportRows(report, "en"));
      setPdfNote(null);
    } catch {
      setPdfNote("The PDF could not be made on this device.");
    }
  };

  return (
    <WebsiteShell active="reports" topNotice={content?.sample ? "Sample report shown." : undefined}>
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
            Reports
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>One report per check</span>
        </div>
        {content?.sample ? (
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
              {content.sample}
            </span>
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "2 1 480px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...glassCard, gap: 0, padding: "22px 24px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "10px" }}>
              <span style={{ fontSize: "20px", fontWeight: 500 }}>Authenticity report</span>
              {content?.sample ? (
                <span style={{ padding: "5px 12px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "12px" }}>
                  {content.sample}
                </span>
              ) : null}
            </div>
            {reportRows.map((row) => (
              <div
                key={row.label}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px 24px",
                  padding: "14px 0",
                  borderBottom: "1px solid rgba(255,255,255,.07)",
                }}
              >
                <span style={{ flex: "0 0 150px", fontSize: "12px", color: "#9a9aa3" }}>{row.label}</span>
                <span style={{ flex: "1 1 260px", color: row.color, fontWeight: 500, overflowWrap: "anywhere" }}>
                  {row.value}
                </span>
              </div>
            ))}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <span style={{ flex: "0 0 150px", fontSize: "12px", color: "#9a9aa3" }}>Fingerprint (SHA-256)</span>
              <span
                style={{
                  flex: "1 1 260px",
                  color: "#f4f4f5",
                  fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace",
                  fontSize: "13px",
                  overflowWrap: "anywhere",
                }}
              >
                {content?.sha256}
              </span>
            </div>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              This is a first assessment, not legal proof. The fingerprint shows whether the file changed.
            </span>
          </div>
        </div>

        <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Save or share
            </span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
              {report ? "The PDF holds the same facts as this page." : "Check a file first to get a PDF of its report."}
            </span>
            {report && lang !== "en" ? (
              <span style={{ fontSize: "13px", color: "#c9c9cf" }}>The PDF is in English.</span>
            ) : null}
            {report ? (
            <button
              type="button"
              className="cta"
              onClick={downloadPdf}
              style={{
                alignSelf: "flex-start",
                padding: "12px 18px",
                borderRadius: "999px",
                fontWeight: 500,
                fontSize: "13px",
                minHeight: "20px",
                background: "#ffffff",
                color: "#070707",
                border: 0,
              }}
            >
              Download PDF
            </button>
            ) : null}
            {pdfNote ? (
              <span role="status" style={{ fontSize: "13px", color: "#c9c9cf" }}>
                {pdfNote}
              </span>
            ) : null}
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Language
            </span>
            {LANGUAGES.map((option) => (
              <div key={option.lang} style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                <input
                  id={option.lang}
                  name="lang"
                  type="radio"
                  checked={lang === option.lang}
                  onChange={() => chooseLanguage(option.lang)}
                  style={{ width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" }}
                />
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <label htmlFor={option.lang} style={{ fontWeight: 500 }}>{option.name}</label>
                  <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{option.status}</span>
                </div>
              </div>
            ))}
          </div>

        </div>
      </div>
    </WebsiteShell>
  );
}
