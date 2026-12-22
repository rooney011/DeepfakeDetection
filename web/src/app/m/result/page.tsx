"use client";

import { MobileShell } from "@/components/MobileShell";
import { fileTestsHeading, findingWithSample, formatLikelihood, likelihoodLine, viewReport } from "@/lib/fileReportView";
import { findReport, latestReport } from "@/lib/reports";
import { language } from "@/lib/settings";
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

interface ResultContent {
  title: string;
  /** "Sample" in the chosen language, or null when no step is a sample. */
  sample: string | null;
  answer: string;
  answerColor: string;
  reason: string;
  likelihood: string;
  chart: ReturnType<typeof likelihoodLine>;
  testsHeading: string;
  steps: { n: number; name: string; value: string }[];
  nextStep: string;
  reportHref: string;
}

/** Shown until this device has a report of its own. Every value in it is a sample. */
const SAMPLE: ResultContent = {
  title: "Photo check",
  sample: "Sample",
  answer: "Likely manipulated",
  answerColor: "#FFCB3D",
  reason: "Likelihood is 0.90 or more, and a second test agrees.",
  likelihood: "0.94",
  chart: {
    line: "M4 30H50L62 8H140",
    fill: "M4 30H50L62 8H140V52H4z",
    end: { x: 140, y: 8 },
    label: "Likelihood rose from 0.50 to 0.94 after the photo test and stayed there",
  },
  testsHeading: "Tests, all on this phone",
  steps: [
    { n: 1, name: "Quality check", value: "Clear enough" },
    { n: 2, name: "Photo test", value: "0.96 AI-made" },
    { n: 3, name: "Stability test", value: "0.91, sign held" },
  ],
  nextStep: "Ask the sender for the original file",
  reportHref: "/m/report",
};

/** The report named in the address (?id=), or the latest one on this device, or the sample. */
function loadContent(): ResultContent {
  const id = new URLSearchParams(window.location.search).get("id");
  const report = (id ? findReport(id) : undefined) ?? latestReport();
  if (!report) return SAMPLE;
  const v = viewReport(report, language());
  return {
    title: v.title,
    sample: v.sample ? v.sampleWord : null,
    answer: v.answer,
    answerColor: v.answerColor,
    reason: v.reason,
    likelihood: formatLikelihood(v.likelihood),
    chart: likelihoodLine(v.steps),
    testsHeading: fileTestsHeading(v),
    steps: v.steps.map((step) => ({ n: step.n, name: step.name, value: findingWithSample(step, v.sampleWord) })),
    nextStep: v.nextStep,
    reportHref: `/m/report?id=${encodeURIComponent(v.id)}`,
  };
}

export default function MobileResultPage() {
  const [content, setContent] = useState<ResultContent | null>(null);
  useEffect(() => setContent(loadContent()), []);

  return (
    <MobileShell active="file">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <Link
            className="ib"
            href="/m"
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
            {content?.title}
          </h1>
          {content?.sample ? (
            <span style={{ padding: "4px 10px", borderRadius: "999px", border: "1px solid #FFC940", color: "#FFC940", fontSize: "11px", whiteSpace: "nowrap", flex: "none" }}>
              {content.sample}
            </span>
          ) : null}
        </div>

        {content ? (
          <>
            <div className="g" style={mobileCard}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answer</span>
              <span style={{ fontSize: "26px", fontWeight: 500, color: content.answerColor, letterSpacing: "-0.01em" }}>
                {content.answer}
              </span>
              <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                {content.reason}
              </span>
            </div>

            <div className="g" style={mobileCard}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood</span>
                  <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>{content.likelihood}</span>
                  <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Started at 0.50</span>
                </div>
                <svg
                  viewBox="0 0 150 56"
                  role="img"
                  aria-label={content.chart.label}
                  style={{ width: "130px", height: "48px", flex: "none" }}
                >
                  <path d="M4 30H146" stroke="rgba(255,255,255,.12)" strokeDasharray="3 4" />
                  <path d={content.chart.fill} fill="rgba(255,194,26,.14)" />
                  <path d={content.chart.line} fill="none" stroke="#FFCB3D" strokeWidth="2" strokeLinejoin="round" />
                  <circle cx={content.chart.end.x} cy={content.chart.end.y} r="4" fill="#FFCB3D" />
                </svg>
              </div>
            </div>

            <div style={{ ...mobileCard, gap: "2px" }}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{content.testsHeading}</span>
              {content.steps.map((step, i) => (
                <div
                  key={step.n}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "10px 0",
                    ...(i < content.steps.length - 1 ? { borderBottom: "1px solid rgba(255,255,255,.08)" } : {}),
                  }}
                >
                  <span style={{ width: "24px", height: "24px", borderRadius: "50%", border: "1px solid rgba(255,255,255,.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px", flex: "none" }}>
                    {step.n}
                  </span>
                  <span style={{ flex: 1, fontWeight: 500, whiteSpace: "nowrap" }}>{step.name}</span>
                  <span style={{ fontSize: "13px", color: "#c9c9cf", textAlign: "right" }}>{step.value}</span>
                </div>
              ))}
            </div>

            <div style={mobileCard}>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Next step</span>
              <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
                {content.nextStep}
              </span>
            </div>

            <Link
              className="cta"
              href={content.reportHref}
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
                boxShadow: "0 0 24px rgba(255,255,255,.3)",
              }}
            >
              Open the report
            </Link>
          </>
        ) : null}
      </main>
    </MobileShell>
  );
}
