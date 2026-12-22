import type { Answer, Kind, Report, Step, TestId, TestResult } from "@deepfake/contract";
import { ANSWER_THRESHOLDS, PRIOR_LIKELIHOOD, TEST_POLICIES } from "./thresholds";

const EPSILON = 1e-6;

export function clampProbability(p: number): number {
  if (!Number.isFinite(p)) return PRIOR_LIKELIHOOD;
  return Math.min(1 - EPSILON, Math.max(EPSILON, p));
}

export function logit(p: number): number {
  const c = clampProbability(p);
  return Math.log(c / (1 - c));
}

export function sigmoid(z: number): number {
  if (!Number.isFinite(z)) return PRIOR_LIKELIHOOD;
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

/**
 * Returns true when a stability test ran and invalidated the photo sign.
 */
export function isPhotoCancelledByStability(results: readonly TestResult[]): boolean {
  return results.some((r) => r.id === "stability" && r.status === "done" && r.sign === "not_useful");
}

/**
 * Combines calibrated test probabilities in log-odds space starting from 50%.
 * - Stability only confirms or cancels the photo sign; it never adds its own evidence.
 * - Tests with status !== "done", sign === "not_useful", or probability === null do not change likelihood.
 */
export function combineLikelihood(results: readonly TestResult[]): number {
  const photoCancelled = isPhotoCancelledByStability(results);
  let logOdds = logit(PRIOR_LIKELIHOOD);

  for (const result of results) {
    if (result.status !== "done") continue;
    if (result.sign === "not_useful") continue;
    if (result.probability === null) continue;
    if (result.id === "stability") continue;
    if (result.id === "photo" && photoCancelled) continue;

    const weight = TEST_POLICIES[result.id].weight;
    if (weight === 0) continue;

    logOdds += logit(result.probability) * weight;
  }

  return Number(sigmoid(logOdds).toFixed(4));
}

export function countAgreeingFakeTests(results: readonly TestResult[]): number {
  const photoCancelled = isPhotoCancelledByStability(results);
  const agreeing = new Set<TestId>();

  for (const result of results) {
    if (result.status !== "done") continue;
    if (result.sign === "not_useful") continue;
    if (result.id === "photo" && photoCancelled) continue;

    if (result.id === "stability") {
      const photo = results.find((r) => r.id === "photo");
      const photoFake =
        photo &&
        photo.status === "done" &&
        !photoCancelled &&
        (photo.sign === "strong_fake" || photo.sign === "weak_fake");
      if (photoFake && result.probability !== null && result.probability >= ANSWER_THRESHOLDS.agreeingFakeMinProbability) {
        agreeing.add("stability");
      }
      continue;
    }

    if (result.sign === "strong_fake" || result.sign === "weak_fake") {
      agreeing.add(result.id);
    }
  }

  return agreeing.size;
}

export interface DecisionContext {
  kind: Kind;
  steps: readonly Step[];
  allApplicableRan: boolean;
  hasFace?: boolean;
  serverConsentRefused?: boolean;
}

export interface AnswerDecision {
  answer: Answer;
  likelihood: number;
  manipulation: Report["manipulation"];
  reasonKey:
    | "likely_manipulated_photo"
    | "likely_manipulated_face_swap"
    | "likely_manipulated_voice"
    | "likely_manipulated_general"
    | "no_sign_found"
    | "inconclusive_quality"
    | "inconclusive_stability_failed"
    | "inconclusive_face_server_refused"
    | "inconclusive_live_refused"
    | "inconclusive_mixed";
}

function detectManipulationType(results: readonly TestResult[]): Report["manipulation"] {
  const photoCancelled = isPhotoCancelledByStability(results);
  const fakeIds = new Set(
    results
      .filter((r) => r.status === "done" && (r.sign === "strong_fake" || r.sign === "weak_fake"))
      .filter((r) => !(r.id === "photo" && photoCancelled))
      .map((r) => r.id),
  );

  if (fakeIds.has("voice")) return "ai_voice";
  if (fakeIds.has("face_swap") || fakeIds.has("live_turn") || fakeIds.has("live_hand")) {
    return "face_swap";
  }
  if (fakeIds.has("photo") || fakeIds.has("origin")) return "ai_made_image";
  return null;
}

export function decideAnswer(ctx: DecisionContext): AnswerDecision {
  const results = ctx.steps.map((s) => s.result);
  const likelihood = combineLikelihood(results);
  const agreeingFakeCount = countAgreeingFakeTests(results);

  if (likelihood >= ANSWER_THRESHOLDS.likelyManipulatedMin && agreeingFakeCount >= 2) {
    const manipulation = detectManipulationType(results);
    const reasonKey =
      manipulation === "ai_made_image"
        ? "likely_manipulated_photo"
        : manipulation === "face_swap"
          ? "likely_manipulated_face_swap"
          : manipulation === "ai_voice"
            ? "likely_manipulated_voice"
            : "likely_manipulated_general";
    return {
      answer: "likely_manipulated",
      likelihood,
      manipulation,
      reasonKey,
    };
  }

  const qualityFailed = results.some(
    (r) => r.id === "quality" && (r.status !== "done" || r.sign === "not_useful"),
  );
  const stabilityCancelled = isPhotoCancelledByStability(results);
  const liveRefused = results.some(
    (r) => (r.id === "live_turn" || r.id === "live_hand") && r.sign === "not_useful",
  );
  const faceBlockedNoSign = Boolean(ctx.hasFace && ctx.serverConsentRefused);

  if (
    ctx.allApplicableRan &&
    likelihood <= ANSWER_THRESHOLDS.noSignFoundMax &&
    !qualityFailed &&
    !stabilityCancelled &&
    !faceBlockedNoSign
  ) {
    return {
      answer: "no_sign_found",
      likelihood,
      manipulation: null,
      reasonKey: "no_sign_found",
    };
  }

  const reasonKey = qualityFailed
    ? "inconclusive_quality"
    : stabilityCancelled
      ? "inconclusive_stability_failed"
      : faceBlockedNoSign
        ? "inconclusive_face_server_refused"
        : liveRefused
          ? "inconclusive_live_refused"
          : "inconclusive_mixed";

  return {
    answer: "inconclusive",
    likelihood,
    manipulation: null,
    reasonKey,
  };
}
