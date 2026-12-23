// Answer rules (CLAUDE.md section 5). The only answers are likely_manipulated, no_sign_found and inconclusive.

import type { Answer, Kind, TestId, TestResult } from "@dfd/contract";
import { agreeingTests, combinedLikelihood, contributions, findResult, isUsable } from "./evidence";
import { ANSWER, LIMIT_TOLERANCE, TESTS } from "./thresholds";

/** Why the engine gave its answer. Picks the report's reason and next step. */
export type Cause =
  | "confirmed"                   // likely_manipulated: a second test agreed
  | "one_strong_test"             // likely_manipulated: a strong sign from a test that has no second test (voice)
  | "signed_label"                // likely_manipulated: the file's own verified label says it was made with AI
  | "all_clear"                   // no_sign_found
  | "poor_quality"                // the rest are inconclusive, most important first
  | "person_left"                 // live: the other person left the call before the check finished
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
  /** Tests that apply but did not run because time ran out or the check was stopped. */
  notReached: readonly TestId[];
  hasFace: boolean;
  consent: boolean;
  timedOut: boolean;
  /** The page stopped the check (for example the user hung up) before every test had run. */
  stopped?: boolean;
  /**
   * Live check: the other person left the call before every test had run. A warning, like a refusal
   * (CLAUDE.md section 5). A dropped connection is not this: it stays a connection problem.
   */
  personLeft?: boolean;
}

/** At or above the likely_manipulated limit, allowing for rounding (thresholds.ts, LIMIT_TOLERANCE). */
export const reachesManipulatedLimit = (likelihood: number): boolean =>
  likelihood >= ANSWER.likelyManipulatedMin - LIMIT_TOLERANCE;

/** At or below the no_sign_found limit, allowing for rounding. */
const withinNoSignLimit = (likelihood: number): boolean => likelihood <= ANSWER.noSignMax + LIMIT_TOLERANCE;

/**
 * A strong sign, at or above the limit, from a test that needs no second test in this kind of check
 * (ANSWER.enoughAlone). In a live check the voice is not one of them: it still needs a second test to agree.
 */
const strongAlone = (results: readonly TestResult[], kind: Kind): TestId[] =>
  results
    .filter(
      (r) =>
        (ANSWER.enoughAlone[r.id]?.includes(kind) ?? false) &&
        r.status === "done" &&
        r.sign === "strong_fake" &&
        r.probability !== null &&
        reachesManipulatedLimit(r.probability),
    )
    .map((r) => r.id);

/**
 * Which likely_manipulated rule the results meet, if any. The agent stops as soon as one does.
 * A verified AI-made origin label names itself as the cause, so the reason never claims that a second test agreed.
 */
export function manipulatedCause(
  results: readonly TestResult[],
  kind: Kind,
): "confirmed" | "one_strong_test" | "signed_label" | null {
  if (!reachesManipulatedLimit(combinedLikelihood(results, kind))) return null;
  const alone = strongAlone(results, kind);
  if (alone.includes("origin")) return "signed_label";
  if (agreeingTests(results).length >= ANSWER.agreeingTestsNeeded) return "confirmed";
  return alone.length > 0 ? "one_strong_test" : null;
}

export function decide(input: DecideInput): Decision {
  const { kind, results, refused, notReached, hasFace, consent, timedOut, stopped = false, personLeft = false } = input;
  const likelihood = combinedLikelihood(results, kind);

  const manipulated = manipulatedCause(results, kind);
  if (manipulated) return { answer: "likely_manipulated", likelihood, cause: manipulated };

  // An extra test the user did not allow (the voice test in a live check, TestSpec.extraFor) keeps its skipped step in
  // the log, but the answer is what it would be without it: the live check works as before when the box is not ticked.
  const extra = (test: TestId): boolean => TESTS[test].extraFor?.includes(kind) ?? false;
  const counted = results.filter((r) => !(r.status === "skipped" && extra(r.id)));
  const refusedCounted = refused.filter((t) => !extra(t));
  const anyEvidence = contributions(results).length > 0;
  const everyTestRan =
    refusedCounted.length === 0 &&
    notReached.length === 0 &&
    counted.every((r) => r.status === "done" && r.sign !== "not_useful");
  // A face needs the server face test: the photo model is not a face-swap detector (CLAUDE.md section 8).
  // Without a finished face test there is no no_sign_found, whether the server was refused or did not run.
  const faceTestMissing =
    hasFace && TESTS.face_swap.kinds.includes(kind) && !results.some((r) => r.id === "face_swap" && r.status === "done");

  if (anyEvidence && everyTestRan && !faceTestMissing && !timedOut && !stopped && withinNoSignLimit(likelihood)) {
    return { answer: "no_sign_found", likelihood, cause: "all_clear" };
  }

  return { answer: "inconclusive", likelihood, cause: inconclusiveCause() };

  function inconclusiveCause(): Cause {
    // Only a finished quality check can say the media is too small or blurred; a crashed one cannot.
    const quality = findResult(results, "quality");
    if (quality?.status === "done" && quality.sign === "not_useful") return "poor_quality";
    if (personLeft && kind === "live") return "person_left";
    // Only a finished live step can mean the person did not follow; a failed or timed-out one cannot.
    if (results.some((r) => r.id.startsWith("live_") && r.status === "done" && r.sign === "not_useful")) {
      return "instructions_not_followed";
    }
    if (refusedCounted.length > 0 || (faceTestMissing && !consent)) return "needs_consent";
    if (reachesManipulatedLimit(likelihood)) return "no_second_test";
    // A stopped check did not finish its tests either; "ran out of time" would not be true.
    if (results.some((r) => r.status === "failed") || stopped) return "tests_failed";
    if (timedOut || notReached.length > 0) return "out_of_time";
    // The user agreed, but the face test did not run (no server runner was given): it could not finish.
    if (faceTestMissing) return "tests_failed";
    // A photo sign that the stability test cancelled still ran: that is "no clear sign", not "nothing ran".
    if (!results.some(isUsable)) return "nothing_ran";
    return "mixed";
  }
}
