import type { Kind, Report, Step, TestId, TestResult } from "@deepfake/contract";
import { combineLikelihood, decideAnswer } from "./evidence";
import { getReportText } from "./templates";
import {
  MAX_AGENT_SECONDS,
  PRIOR_LIKELIHOOD,
  STABILITY_THRESHOLDS,
  TEST_POLICIES,
  type Language,
} from "./thresholds";

export type TestRunner = (test: TestId) => Promise<TestResult>;

export interface AgentInput {
  id: string;
  kind: Exclude<Kind, "caller">;
  sha256: string | null;
  hasFace?: boolean;
  consent?: boolean;
  availableTests: readonly TestId[];
  runTest: TestRunner;
  language?: Language;
  /** Optional clock in ms for deterministic testing. */
  nowMs?: () => number;
}

const TESTS_BY_KIND: Record<Exclude<Kind, "caller">, readonly TestId[]> = {
  photo: ["quality", "photo", "stability", "origin", "face_swap"],
  voice: ["voice"],
  video: ["quality", "face_swap", "voice"],
  live: ["quality", "live_look", "live_turn", "live_hand"],
};

export function scoreTestUsefulness(
  test: TestId,
  currentLikelihood: number,
): number {
  const policy = TEST_POLICIES[test];
  const p = Math.min(0.99, Math.max(0.01, currentLikelihood));
  return (p * (1 - p) * policy.strength) / (policy.typicalSeconds + 0.5);
}

export function getApplicableTests(
  kind: Exclude<Kind, "caller">,
  availableTests: ReadonlySet<TestId>,
  completedResults: readonly TestResult[],
  hasFace: boolean,
  consent: boolean,
): TestId[] {
  const completedIds = new Set(completedResults.map((r) => r.id));
  const candidateOrder = TESTS_BY_KIND[kind];
  const result: TestId[] = [];

  for (const test of candidateOrder) {
    if (completedIds.has(test)) continue;
    if (!availableTests.has(test)) continue;

    const policy = TEST_POLICIES[test];
    if (policy.requiresConsent && !consent) continue;

    if (test === "face_swap" && kind === "photo" && !hasFace) continue;

    if (test === "stability") {
      const photo = completedResults.find((r) => r.id === "photo");
      if (!photo || photo.status !== "done" || photo.probability === null) continue;
      if (photo.probability <= STABILITY_THRESHOLDS.triggerAbove) continue;
    }

    if ((test === "live_turn" || test === "live_hand") && availableTests.has("live_look")) {
      const look = completedResults.find((r) => r.id === "live_look");
      if (!look) continue;
    }

    result.push(test);
  }

  return result;
}

export async function runAgent(input: AgentInput): Promise<Report> {
  const lang = input.language ?? "en";
  const copy = getReportText(lang);
  const nowMs = input.nowMs ?? (() => Date.now());
  const startMs = nowMs();

  const availableSet = new Set(input.availableTests);
  const hasFace = Boolean(input.hasFace);
  const consent = Boolean(input.consent);
  const steps: Step[] = [];
  let currentLikelihood = PRIOR_LIKELIHOOD;

  while (true) {
    const elapsedSeconds = (nowMs() - startMs) / 1000;
    if (elapsedSeconds >= MAX_AGENT_SECONDS) {
      break;
    }

    const completedResults = steps.map((s) => s.result);
    const qualityResult = completedResults.find((r) => r.id === "quality");
    if (qualityResult && (qualityResult.status !== "done" || qualityResult.sign === "not_useful")) {
      break;
    }

    const candidates = getApplicableTests(
      input.kind,
      availableSet,
      completedResults,
      hasFace,
      consent,
    );
    if (candidates.length === 0) {
      break;
    }

    let bestTest = candidates[0];
    let bestScore = -1;
    for (const candidate of candidates) {
      const score = scoreTestUsefulness(candidate, currentLikelihood);
      if (score > bestScore) {
        bestScore = score;
        bestTest = candidate;
      }
    }

    const testResult = await input.runTest(bestTest);
    const nextResults = [...completedResults, testResult];
    currentLikelihood = combineLikelihood(nextResults);

    steps.push({
      test: bestTest,
      why: copy.why[bestTest],
      result: testResult,
      likelihoodAfter: currentLikelihood,
    });

    const remaining = getApplicableTests(
      input.kind,
      availableSet,
      nextResults,
      hasFace,
      consent,
    );
    const preliminary = decideAnswer({
      kind: input.kind,
      steps,
      allApplicableRan: remaining.length === 0,
      hasFace,
      serverConsentRefused: hasFace && !consent,
    });

    if (preliminary.answer === "likely_manipulated") {
      break;
    }
  }

  const completedResults = steps.map((s) => s.result);
  const remainingAfterLoop = getApplicableTests(
    input.kind,
    availableSet,
    completedResults,
    hasFace,
    consent,
  );
  const qualityFailed = completedResults.some(
    (r) => r.id === "quality" && (r.status !== "done" || r.sign === "not_useful"),
  );

  const decision = decideAnswer({
    kind: input.kind,
    steps,
    allApplicableRan: !qualityFailed && remainingAfterLoop.length === 0,
    hasFace,
    serverConsentRefused: hasFace && !consent,
  });

  const hasSampleStep = steps.some((s) => s.result.source === "sample");
  const reasonText = copy.reasons[decision.reasonKey];
  const reason = hasSampleStep ? `Sample: ${reasonText}` : reasonText;

  return {
    id: input.id,
    kind: input.kind,
    createdAt: new Date(nowMs()).toISOString(),
    answer: decision.answer,
    likelihood: decision.likelihood,
    manipulation: decision.manipulation,
    steps,
    reason,
    nextStep: copy.nextSteps[decision.reasonKey],
    sha256: input.sha256,
  };
}
