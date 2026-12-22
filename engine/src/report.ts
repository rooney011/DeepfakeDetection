// Report: answer, likelihood, step log, reason, next step and SHA-256 (CLAUDE.md section 4, feature 5).

import type { Answer, Report, Step, TestResult } from "@dfd/contract";
import type { Decision } from "./answer";
import { contributions } from "./evidence";
import { type CheckKind, nextStepText, reasonText } from "./words";

/** The words for each answer, exactly as CLAUDE.md section 3 writes them. Telugu and Hindi are in i18n. */
export const ANSWER_LABELS: Readonly<Record<Answer, string>> = {
  likely_manipulated: "Likely manipulated",
  no_sign_found: "No sign of manipulation found",
  inconclusive: "Inconclusive",
};

/** True when any step's result is a sample, not a real model: the screen must then show "Sample" (rule 1). */
export const isSample = (report: Pick<Report, "steps">): boolean =>
  report.steps.some((step) => step.result.source === "sample");

/** SHA-256 of the original file, before any change, with Web Crypto. Works offline in the browser and in Node. */
export async function sha256Hex(data: BufferSource | Blob): Promise<string> {
  const bytes = data instanceof Blob ? await data.arrayBuffer() : data;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What kind of manipulation the strongest fake sign points to. */
export function manipulationOf(kind: CheckKind, results: readonly TestResult[]): Report["manipulation"] {
  const strongest = contributions(results)
    .filter((c) => c.logOdds > 0)
    .sort((a, b) => b.logOdds - a.logOdds)[0];
  switch (strongest?.test) {
    case "photo":
      return "ai_made_image";
    case "origin":
      return kind === "photo" ? "ai_made_image" : null;
    case "voice":
      return "ai_voice";
    case "face_swap":
    case "live_look":
    case "live_turn":
    case "live_hand":
      return "face_swap";
    default:
      return null;
  }
}

export interface BuildReportInput {
  id: string;
  createdAt: string;
  kind: CheckKind;
  steps: Step[];
  decision: Decision;
  sha256: string | null;
}

export function buildReport({ id, createdAt, kind, steps, decision, sha256 }: BuildReportInput): Report {
  const manipulation =
    decision.answer === "likely_manipulated" ? manipulationOf(kind, steps.map((s) => s.result)) : null;
  return {
    id,
    kind,
    createdAt,
    answer: decision.answer,
    likelihood: decision.likelihood,
    manipulation,
    steps,
    reason: reasonText(decision.cause, kind, manipulation),
    nextStep: nextStepText(decision.cause, kind),
    sha256,
  };
}
