// The profile kept on this device only: there are no accounts, so nothing here is sent anywhere. Only a display
// name is kept. Never store media, phone numbers, card numbers, OTPs, CVVs, PINs or credit limits here
// (CLAUDE.md rules 5 and 6). The counts are read from the saved reports (src/lib/reports.ts), never stored.
import { isSample, type Report } from "@dfd/engine";
import { listReports } from "./reports";

const NAME_KEY = "dfd.profile.name";
export const DEFAULT_NAME = "Pavan";
export const NAME_MAX = 40;
/** Fired on window when the name changes in this tab, so the sidebar can show the new name at once. */
export const PROFILE_EVENT = "dfd-profile";

/** The saved name, or "Pavan". The browser may block storage: then the default shows and the page still opens. */
export function profileName(): string {
  if (typeof window === "undefined") return DEFAULT_NAME;
  try {
    const saved = window.localStorage.getItem(NAME_KEY)?.trim();
    return saved ? saved.slice(0, NAME_MAX) : DEFAULT_NAME;
  } catch {
    return DEFAULT_NAME; // storage blocked
  }
}

/** Saves the name. An empty name goes back to the default. False when storage is blocked and nothing was saved. */
export function setProfileName(name: string): boolean {
  const clean = name.trim().slice(0, NAME_MAX);
  let saved = true;
  try {
    if (clean && clean !== DEFAULT_NAME) window.localStorage.setItem(NAME_KEY, clean);
    else window.localStorage.removeItem(NAME_KEY);
  } catch {
    saved = false; // storage blocked: not saved
  }
  window.dispatchEvent(new Event(PROFILE_EVENT));
  return saved;
}

export interface CheckCounts {
  total: number;
  byAnswer: Record<Report["answer"], number>;
  /** How many of the saved checks are samples (CLAUDE.md rule 1). */
  samples: number;
}

/** Real counts from the checks saved on this device. */
export function checkCounts(): CheckCounts {
  const reports = listReports();
  const byAnswer: Record<Report["answer"], number> = { likely_manipulated: 0, no_sign_found: 0, inconclusive: 0 };
  for (const report of reports) if (report.answer in byAnswer) byAnswer[report.answer] += 1;
  return { total: reports.length, byAnswer, samples: reports.filter((r) => isSample(r)).length };
}
