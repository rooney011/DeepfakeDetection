// Finished reports kept on this device so the result, report and past-check screens can show them.
// A Report holds answers, likelihoods, the step log and the file's SHA-256 fingerprint: never the media itself
// (CLAUDE.md rule 6). Caller results are not kept: a caller check may involve a phone number.
import type { Report } from "@dfd/engine";

const KEY = "dfd.reports";
const MAX_KEPT = 50;

export function listReports(): Report[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as Report[]) : [];
  } catch {
    return [];
  }
}

export function saveReport(report: Report): void {
  const rest = listReports().filter((r) => r.id !== report.id);
  window.localStorage.setItem(KEY, JSON.stringify([report, ...rest].slice(0, MAX_KEPT)));
}

export function latestReport(): Report | undefined {
  return listReports()[0];
}

export function findReport(id: string): Report | undefined {
  return listReports().find((r) => r.id === id);
}

export function clearReports(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // storage blocked: nothing was saved
  }
}
