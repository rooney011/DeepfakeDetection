// The label and value rows of the report screens (phone /m/report and website /reports), built from a saved Report.
// Browser only for reportFromAddress: it reads the address and this device's saved reports.
import type { Lang, Report } from "@dfd/engine";
import { findingWithSample, formatChecked, formatLikelihood, viewReport } from "./fileReportView";
import { findReport, latestReport } from "./reports";

export interface FileReportRow {
  label: string;
  value: string;
  color: string;
}

export interface FileReportContent {
  /** The report's id, or null for the fixed sample. */
  id: string | null;
  /** "Sample" in the chosen language when any step is a sample, otherwise null. */
  sample: string | null;
  rows: FileReportRow[];
  /** The full SHA-256 fingerprint, or the words for a check without a file. */
  sha256: string;
}

/**
 * The report named in the address (?id=), or the latest one on this device when the address names none. Undefined
 * when there is none, and when the named report is not on this device: a link to one report never shows another.
 */
export function reportFromAddress(): Report | undefined {
  const id = new URLSearchParams(window.location.search).get("id");
  return id ? findReport(id) : latestReport();
}

const PLAIN = "#f4f4f5";

export function fileReportRows(report: Report, lang: Lang): FileReportContent {
  const v = viewReport(report, lang);
  const mark = (text: string) => (v.sample ? `${text} (${v.sampleWord})` : text);
  return {
    id: v.id,
    sample: v.sample ? v.sampleWord : null,
    rows: [
      { label: "Answer", value: mark(v.answer), color: v.answerColor },
      { label: "Reason", value: v.reason, color: PLAIN },
      { label: "Likelihood", value: mark(formatLikelihood(v.likelihood)), color: PLAIN },
      { label: "Type", value: v.title, color: PLAIN },
      { label: "Checked", value: formatChecked(v.createdAt), color: PLAIN },
      ...v.steps.map((step) => ({
        label: `Step ${step.n}`,
        value: `${step.name}: ${findingWithSample(step, v.sampleWord)}`,
        color: PLAIN,
      })),
      { label: "Next step", value: v.nextStep, color: PLAIN },
    ],
    sha256: v.sha256 ?? "None. A live check has no file.",
  };
}
