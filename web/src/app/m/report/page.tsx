"use client";

import { MobileShell } from "@/components/MobileShell";
import { fileReportRows, reportFromAddress, type FileReportContent } from "@/lib/fileReportRows";
import { downloadReportPdf } from "@/lib/reportPdf";
import { language } from "@/lib/settings";
import type { Report } from "@dfd/engine";
import Link from "next/link";
import { useEffect, useState } from "react";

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

/** Shown until this device has a report of its own. Every value in it is a sample. */
const SAMPLE: FileReportContent = {
  id: null,
  sample: "Sample",
  rows: [
    { label: "Answer", value: "Likely manipulated", color: "#FFCB3D" },
    { label: "Likelihood", value: "0.94", color: "#f4f4f5" },
    { label: "File", value: "forwarded_photo.jpg", color: "#f4f4f5" },
    { label: "Checked", value: "22 Dec 2026, 18:42", color: "#f4f4f5" },
    { label: "Step 1", value: "Quality check: clear enough", color: "#f4f4f5" },
    { label: "Step 2", value: "Photo test: 0.96 AI-made", color: "#f4f4f5" },
    { label: "Step 3", value: "Stability test: sign held", color: "#f4f4f5" },
    { label: "Next step", value: "Ask the sender for the original file", color: "#f4f4f5" },
  ],
  sha256: "9f2c41d8…b07e3a15",
};

export default function MobileReportPage() {
  const [content, setContent] = useState<FileReportContent | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [english, setEnglish] = useState(true);
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  useEffect(() => {
    const found = reportFromAddress();
    const lang = language();
    setReport(found ?? null);
    setEnglish(lang === "en");
    setContent(found ? fileReportRows(found, lang) : SAMPLE);
  }, []);
  const reportRows = content?.rows ?? [];
  // Made on this phone from the open report, in English (the standard PDF fonts cannot draw Telugu or Hindi).
  const downloadPdf = () => {
    if (!report) return;
    try {
      downloadReportPdf(fileReportRows(report, "en"));
      setPdfNote(null);
    } catch {
      setPdfNote("The PDF could not be made on this phone.");
    }
  };

  return (
    <MobileShell active="file">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <Link
            className="ib"
            href={content?.id ? `/m/result?id=${encodeURIComponent(content.id)}` : "/m/result"}
            aria-label="Back"
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "rgba(255,255,255,.06)",
              border: "1px solid rgba(255,255,255,.12)",
              color: "#f4f4f5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flex: "none",
            }}
          >
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            Report
          </h1>
          {content?.sample ? (
            <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
              {content.sample}
            </span>
          ) : null}
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "18px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
            Authenticity report
          </span>
          {reportRows.map((row) => (
            <div
              key={row.label}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: "14px",
                padding: "9px 0",
                borderBottom: "1px solid rgba(255,255,255,.08)",
              }}
            >
              <span style={{ fontSize: "12px", color: "#9a9aa3", flex: "none" }}>{row.label}</span>
              <span style={{ textAlign: "right", color: row.color, fontWeight: 500, fontSize: "13px" }}>
                {row.value}
              </span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", gap: "14px", padding: "9px 0" }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3", flex: "none" }}>SHA-256</span>
            <span style={{ textAlign: "right", color: "#f4f4f5", fontFamily: "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace", fontSize: "12px", minWidth: 0, overflowWrap: "anywhere" }}>
              {content?.sha256}
            </span>
          </div>
        </div>

        <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
          A first assessment, not legal proof. The fingerprint shows whether the file changed.
        </span>
        {report && !english ? <span style={{ fontSize: "13px", color: "#c9c9cf" }}>The PDF is in English.</span> : null}
        {pdfNote ? (
          <span role="status" style={{ fontSize: "13px", color: "#c9c9cf" }}>
            {pdfNote}
          </span>
        ) : null}

        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            className="cta"
            onClick={downloadPdf}
            disabled={!report}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: "48px",
              padding: "0 20px",
              borderRadius: "999px",
              fontWeight: 500,
              fontSize: "14px",
              background: "#ffffff",
              color: "#070707",
              border: 0,
              flex: 1,
            }}
          >
            Download PDF
          </button>
          <button
            type="button"
            className="cta"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: "48px",
              padding: "0 20px",
              borderRadius: "999px",
              fontWeight: 500,
              fontSize: "14px",
              background: "rgba(255,255,255,.06)",
              color: "#f4f4f5",
              border: "1px solid rgba(255,255,255,.22)",
              flex: 1,
            }}
          >
            Share
          </button>
        </div>
      </main>
    </MobileShell>
  );
}
