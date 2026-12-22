// Answer rules (CLAUDE.md section 5). The only answers are likely_manipulated, no_sign_found and inconclusive.

import type { Answer, Kind, TestId, TestResult } from "@dfd/contract";
import { agreeingTests, combinedLikelihood, contributions, findResult } from "./evidence";
import { ANSWER, TESTS } from "./thresholds";

/** Why the engine gave its answer. Picks the report's reason and next step. */
export type Cause =
  | "confirmed"                   // likely_manipulated
  | "all_clear"                   // no_sign_found
  | "poor_quality"                // the rest are inconclusive, most important first
  | "instructions_not_followed"
  | "needs_consent"
  | "no_second_test"
  | "tests_failed"
  | "out_of_time"
  | "nothing_ran"
  | "mixed";

export interface Decision {
  answer: Answer;
  likelihood: number;
  cause: Cause;
}

export interface DecideInput {
  kind: Kind;
  /** Every result in the step log, skipped ones included. */
  results: readonly TestResult[];
  /** Tests that apply but need the server, and the user did not agree. */
  refused: readonly TestId[];
  /** Tests that apply but did not run because time ran out. */
  notReached: readonly TestId[];
  hasFace: boolean;
  consent: boolean;
  timedOut: boolean;
}

export function decide(input: DecideInput): Decision {
  const { kind, results, refused, notReached, hasFace, consent, timedOut } = input;
  const likelihood = combinedLikelihood(results);

  if (likelihood >= ANSWER.likelyManipulatedMin && agreeingTests(results).length >= ANSWER.agreeingTestsNeeded) {
    return { answer: "likely_manipulated", likelihood, cause: "confirmed" };
  }

  const anyEvidence = contributions(results).length > 0;
  const everyTestRan =
    refused.length === 0 &&
    notReached.length === 0 &&
    results.every((r) => r.status === "done" && r.sign !== "not_useful");
  // "Not allowed when a face is present and the server was refused." Applies where the server face test exists.
  const faceTestRefused = hasFace && !consent && TESTS.face_swap.kinds.includes(kind);

  if (anyEvidence && everyTestRan && !faceTestRefused && !timedOut && likelihood <= ANSWER.noSignMax) {
    return { answer: "no_sign_found", likelihood, cause: "all_clear" };
  }

  return { answer: "inconclusive", likelihood, cause: inconclusiveCause() };

  function inconclusiveCause(): Cause {
    if (findResult(results, "quality")?.sign === "not_useful") return "poor_quality";
    // Only a finished live step can mean the person did not follow; a failed or timed-out one cannot.
    if (results.some((r) => r.id.startsWith("live_") && r.status === "done" && r.sign === "not_useful")) {
      return "instructions_not_followed";
    }
    if (refused.length > 0 || faceTestRefused) return "needs_consent";
    if (likelihood >= ANSWER.likelyManipulatedMin) return "no_second_test";
    if (results.some((r) => r.status === "failed")) return "tests_failed";
    if (timedOut || notReached.length > 0) return "out_of_time";
    if (!anyEvidence) return "nothing_ran";
    return "mixed";
  }
}
