// Turns a saved Report into the words and numbers the result, report, checks and dashboard screens show.
// Pure: no React, no storage. The answer words come from ANSWER_LABELS (CLAUDE.md rule 3), and "Sample" shows
// whenever isSample(report) is true (rule 1). Reports are translated with translateReport (draft Telugu and Hindi).
import { ANSWER_LABELS, isSample, thresholds, translate, translateReport, type Lang, type Report, type Step, type TestId } from "@dfd/engine";

/** The colours these screens already use for each answer (check-file "The only three answers"). */
export const ANSWER_COLORS: Readonly<Record<Report["answer"], string>> = {
  likely_manipulated: "#FFCB3D",
  no_sign_found: "#0BEBE9",
  inconclusive: "#f4f4f5",
};

/** The test names on these screens. The engine's own sentences say the rest. */
export const TEST_NAMES: Readonly<Record<TestId, string>> = {
  quality: "Quality check",
  photo: "Photo test",
  stability: "Stability test",
  origin: "Origin check",
  face_swap: "Face-swap test",
  voice: "Voice test",
  live_look: "Look at the camera",
  live_turn: "Head turn",
  live_hand: "Hand across the face",
};

const TITLES: Readonly<Record<Report["kind"], string>> = {
  photo: "Photo check",
  voice: "Voice note check",
  video: "Video check",
  live: "Live check",
  caller: "Caller check",
};

const TYPES: Readonly<Record<Report["kind"], string>> = {
  photo: "Photo",
  voice: "Voice",
  video: "Video",
  live: "Live",
  caller: "Caller",
};

export interface StepView {
  n: number;
  test: TestId;
  name: string;
  why: string;
  finding: string;
  status: Step["result"]["status"];
  sign: Step["result"]["sign"];
  /** This step's result is a sample: show "Sample" next to it. */
  sample: boolean;
  likelihoodAfter: number;
  seconds: string;
}

export interface ReportView {
  id: string;
  kind: Report["kind"];
  title: string;
  type: string;
  answer: string;
  answerColor: string;
  /** Any step is a sample: show "Sample" next to the answer and the likelihood. */
  sample: boolean;
  /** "Sample" in the chosen language. */
  sampleWord: string;
  likelihood: number;
  reason: string;
  nextStep: string;
  steps: StepView[];
  sha256: string | null;
  createdAt: string;
  /** A server test was tried (sent, or tried to send). Skipped ones do not count: nothing was sent for them. */
  usedServer: boolean;
  /**
   * A server test finished, so the file did reach our server. A failed server test may have stopped before anything
   * was sent (no network, a file over 25 MB) or after, so it proves neither (team decision, 23 Dec).
   */
  serverDone: boolean;
  /** Every test that was tried ran on the server, as for a voice note. */
  onlyServer: boolean;
  /** At least one test ran on this device. */
  ranOnPhone: boolean;
  /** Steps that ran (done or failed), and their total time in seconds, as "2.1 s". */
  testsRun: number;
  totalSeconds: string;
}

export function viewReport(report: Report, lang: Lang): ReportView {
  const r = translateReport(report, lang);
  const tried = r.steps.filter((s) => s.result.status !== "skipped");
  const onServer = (s: Step) => thresholds.TESTS[s.test].where === "server";
  return {
    id: r.id,
    kind: r.kind,
    title: TITLES[r.kind],
    type: TYPES[r.kind],
    answer: translate(ANSWER_LABELS[r.answer], lang),
    answerColor: ANSWER_COLORS[r.answer],
    sample: isSample(r),
    sampleWord: translate("Sample", lang),
    likelihood: r.likelihood,
    reason: r.reason,
    nextStep: r.nextStep,
    steps: r.steps.map((s, i) => ({
      n: i + 1,
      test: s.test,
      name: TEST_NAMES[s.test],
      why: s.why,
      finding: s.result.finding,
      status: s.result.status,
      sign: s.result.sign,
      sample: s.result.source === "sample",
      likelihoodAfter: s.likelihoodAfter,
      seconds: `${(s.result.ms / 1000).toFixed(1)} s`,
    })),
    sha256: r.sha256,
    createdAt: r.createdAt,
    usedServer: tried.some(onServer),
    serverDone: r.steps.some((s) => onServer(s) && s.result.status === "done"),
    onlyServer: tried.length > 0 && tried.every(onServer),
    ranOnPhone: tried.some((s) => !onServer(s)),
    testsRun: tried.length,
    totalSeconds: `${(tried.reduce((sum, s) => sum + s.result.ms, 0) / 1000).toFixed(1)} s`,
  };
}

/** The heading over the step list: where the tests ran. Never claims "on this phone" when something was sent. */
export function fileTestsHeading(view: Pick<ReportView, "steps" | "usedServer" | "onlyServer">): string {
  if (view.onlyServer) return "Tests on our server";
  if (view.usedServer) return "Tests on this phone and our server";
  return view.steps.some((s) => s.status !== "skipped") ? "Tests, all on this phone" : "Tests";
}

/** A finding with "Sample" after it when the step is a sample. */
export function findingWithSample(step: StepView, sampleWord: string): string {
  return step.sample ? `${step.finding} (${sampleWord})` : step.finding;
}

export const formatLikelihood = (p: number): string => p.toFixed(2);

/** "22 Dec 2026, 18:42", in this device's time. */
export function formatChecked(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `${date}, ${time(d)}`;
}

/** "Today, 18:42", or "21 Dec, 18:42" for an older check. */
export function formatWhen(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const today = d.toDateString() === now.toDateString();
  return `${today ? "Today" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${time(d)}`;
}

const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

/** "9f2c41d8…b07e3a15", for tight spaces. The full hash is shown wherever it fits. */
export function shortHash(sha256: string | null): string {
  return sha256 ? `${sha256.slice(0, 8)}…${sha256.slice(-8)}` : "";
}

/**
 * The likelihood line drawn in the 150 x 56 box the screens use: it starts at 0.50 on the dashed middle line,
 * then steps to the likelihood after each test. y = 8 at 1.0 and 52 at 0.0.
 */
export function likelihoodLine(steps: readonly { likelihoodAfter: number }[]): {
  line: string;
  fill: string;
  end: { x: number; y: number };
  label: string;
} {
  const y = (p: number) => Math.round((30 - (Math.min(1, Math.max(0, p)) - 0.5) * 44) * 10) / 10;
  const left = 4;
  const right = 140;
  let line = `M${left} 30`;
  let lastY = 30;
  if (steps.length > 0) {
    const w = (right - left) / steps.length;
    steps.forEach((s, i) => {
      const x0 = left + i * w + w * 0.35;
      const rise = Math.min(12, w * 0.4);
      lastY = y(s.likelihoodAfter);
      line += `H${round(x0)}L${round(x0 + rise)} ${lastY}`;
    });
  }
  line += `H${right}`;
  const last = steps.length > 0 ? (steps[steps.length - 1] as { likelihoodAfter: number }).likelihoodAfter : 0.5;
  const label =
    steps.length === 0
      ? "Likelihood stayed at 0.50"
      : `Likelihood went from 0.50 to ${formatLikelihood(last)} over ${steps.length} step${steps.length === 1 ? "" : "s"}`;
  return { line, fill: `${line}V52H${left}z`, end: { x: right, y: lastY }, label };
}

const round = (n: number) => Math.round(n * 10) / 10;
