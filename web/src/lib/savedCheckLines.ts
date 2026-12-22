// One line per check saved on this device, newest first, for the top bar's notification drawer and fingerprint
// search (WebsiteShell). Read from the saved reports (src/lib/reports.ts): only real checks, never examples.
import { formatWhen, viewReport } from "./fileReportView";
import { listReports } from "./reports";
import { language } from "./settings";

export interface SavedCheckLine {
  id: string;
  href: string;
  /** "Photo check". */
  title: string;
  /** "Likely manipulated", with " (Sample)" when the check is a sample. */
  answer: string;
  answerColor: string;
  /** "Today, 18:42". */
  when: string;
  /** The file's SHA-256, or null for a live check, which has no file. */
  sha256: string | null;
}

export function savedCheckLines(): SavedCheckLine[] {
  const lang = language();
  const lines: SavedCheckLine[] = [];
  for (const report of listReports()) {
    try {
      const v = viewReport(report, lang);
      lines.push({
        id: v.id,
        href: `/reports?id=${encodeURIComponent(v.id)}`,
        title: v.title,
        answer: v.sample ? `${v.answer} (${v.sampleWord})` : v.answer,
        answerColor: v.answerColor,
        when: formatWhen(v.createdAt),
        sha256: v.sha256,
      });
    } catch {
      // a damaged saved report: leave it out rather than break the top bar
    }
  }
  return lines;
}

/**
 * Whether a fingerprint matches what was typed: anywhere in the full fingerprint, case and spaces ignored. The short
 * form the screens show ("4eda0e41…39301c83", or with "...") matches by its start and end.
 */
export function matchFingerprint(sha256: string, query: string): boolean {
  const q = query.toLowerCase().replace(/\s+/g, "");
  if (!q) return true;
  const hash = sha256.toLowerCase();
  const parts = q.split(/…|\.\.\./);
  if (parts.length === 2) return hash.startsWith(parts[0] ?? "") && hash.endsWith(parts[1] ?? "");
  return hash.includes(q);
}
