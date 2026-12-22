// The agent: a small decision policy, not a chatbot (CLAUDE.md section 5).
// It picks the most useful test that applies and is allowed, runs it, records why, and repeats
// until a rule gives an answer, no test is left, or the time budget runs out.

import type { Report, Step, TestId, TestResult } from "@dfd/contract";
import { decide } from "./answer";
import { agreeingTests, channelLikelihood, combinedLikelihood, findResult, isUsable } from "./evidence";
import { buildReport } from "./report";
import { ANSWER, LIVE_TIME_BUDGET_MS, STABILITY, TESTS, TIME_BUDGET_MS } from "./thresholds";
import { type CheckKind, badResultFinding, consentFinding, consentWhy, failedFinding, timeoutFinding, whyText } from "./words";

/** Runs one test and returns its result. Supplied by the app: the photo model, the server client, the live check. */
export type Runner = () => Promise<TestResult>;

export interface AgentInput {
  kind: CheckKind;
  /** The user agreed to send this media to our server. */
  consent: boolean;
  /** The media shows a face. */
  hasFace: boolean;
  /** SHA-256 of the original file, or null for a live call. */
  sha256: string | null;
  /** Tests that exist so far. A test with no runner is not part of this check. */
  runners: Partial<Record<TestId, Runner>>;
  /** Clock in milliseconds. Only tests replace it. */
  now?: () => number;
  id?: string;
  createdAt?: string;
}

const ALL_TESTS = Object.keys(TESTS) as TestId[];

export async function runAgent(input: AgentInput): Promise<Report> {
  if ((input.kind as string) === "caller") {
    throw new Error("Use checkCaller for callers. The caller result is never merged with the fake check.");
  }
  const now = input.now ?? (() => Date.now());
  const started = now();
  const budgetMs = input.kind === "live" ? LIVE_TIME_BUDGET_MS : TIME_BUDGET_MS;
  const steps: Step[] = [];
  const results = (): TestResult[] => steps.map((s) => s.result);
  let timedOut = false;
  let notReached: TestId[] = [];

  for (;;) {
    const done = results();
    if (shouldStop(done)) break;
    const open = openTests(input, done);
    if (open.length === 0) break;
    const remainingMs = budgetMs - (now() - started);
    const fits = open.filter((t) => TESTS[t].seconds * 1000 <= remainingMs);
    if (fits.length === 0) {
      timedOut = true;
      notReached = open;
      break;
    }
    const test = pickTest(fits, done);
    const outcome = await runOne(test, input.runners[test] as Runner, remainingMs, now);
    if (outcome.timedOut) timedOut = true;
    steps.push({
      test,
      why: whyText(test, input.kind),
      result: outcome.result,
      likelihoodAfter: combinedLikelihood([...done, outcome.result]),
    });
  }

  // Record tests the user did not allow, so the report says what was left out.
  const ran = results();
  const refused = ALL_TESTS.filter((t) => applies(t, input, ran) && !allowed(t, input));
  const likelihoodNow = combinedLikelihood(ran);
  for (const test of refused) {
    steps.push({ test, why: consentWhy(input.kind), result: skipped(test, input.kind), likelihoodAfter: likelihoodNow });
  }

  const decision = decide({
    kind: input.kind,
    results: results(),
    refused,
    notReached,
    hasFace: input.hasFace,
    consent: input.consent,
    timedOut,
  });

  return buildReport({
    id: input.id ?? crypto.randomUUID(),
    createdAt: input.createdAt ?? new Date(now()).toISOString(),
    kind: input.kind,
    steps,
    decision,
    sha256: input.sha256,
  });
}

/** usefulness = p * (1 - p) * strength / (seconds + 0.5), with p the likelihood of the test's own channel. */
export function usefulness(test: TestId, results: readonly TestResult[]): number {
  const spec = TESTS[test];
  const p = channelLikelihood(results, spec.channel);
  return (p * (1 - p) * spec.strength) / (spec.seconds + 0.5);
}

function shouldStop(done: readonly TestResult[]): boolean {
  const gateFailed = done.some((r) => TESTS[r.id].gate && r.sign === "not_useful");
  const confirmed =
    combinedLikelihood(done) >= ANSWER.likelyManipulatedMin &&
    agreeingTests(done).length >= ANSWER.agreeingTestsNeeded;
  return gateFailed || confirmed;
}

function applies(test: TestId, input: AgentInput, done: readonly TestResult[]): boolean {
  const spec = TESTS[test];
  if (!spec.kinds.includes(input.kind)) return false;
  if (spec.needsFace && !input.hasFace) return false;
  if (test === "stability") {
    // Only worth running when the photo sign is strong enough to need checking.
    const photo = findResult(done, "photo");
    return isUsable(photo) && photo.probability > STABILITY.firstAbove;
  }
  return true;
}

const allowed = (test: TestId, input: AgentInput): boolean => TESTS[test].where === "phone" || input.consent;

function openTests(input: AgentInput, done: readonly TestResult[]): TestId[] {
  const hasRun = (t: TestId) => done.some((r) => r.id === t);
  const available = (t: TestId) => applies(t, input, done) && allowed(t, input) && input.runners[t] !== undefined;
  return ALL_TESTS.filter(
    (t) => available(t) && !hasRun(t) && TESTS[t].requires.every((p) => hasRun(p) || !available(p)),
  );
}

function pickTest(candidates: readonly TestId[], done: readonly TestResult[]): TestId {
  const gate = candidates.find((t) => TESTS[t].gate);
  if (gate) return gate;
  let best = candidates[0] as TestId;
  for (const t of candidates) if (usefulness(t, done) > usefulness(best, done)) best = t;
  return best;
}

async function runOne(
  test: TestId,
  runner: Runner,
  remainingMs: number,
  now: () => number,
): Promise<{ result: TestResult; timedOut: boolean }> {
  const t0 = now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), remainingMs);
  });
  const running = Promise.resolve().then(runner);
  running.catch(() => undefined); // a runner that fails after its timeout must not become an unhandled error
  try {
    const outcome = await Promise.race([running, timeout]);
    if (outcome === "timeout") return { result: failed(test, now() - t0, timeoutFinding), timedOut: true };
    if (!isValidResult(outcome)) return { result: failed(test, now() - t0, badResultFinding), timedOut: false };
    return { result: { ...outcome, id: test }, timedOut: false };
  } catch {
    return { result: failed(test, now() - t0, failedFinding), timedOut: false };
  } finally {
    clearTimeout(timer);
  }
}

function isValidResult(r: TestResult): boolean {
  if (r.probability === null) return true;
  return Number.isFinite(r.probability) && r.probability >= 0 && r.probability <= 1;
}

const failed = (id: TestId, ms: number, finding: string): TestResult => ({
  id, source: "real", status: "failed", probability: null, sign: "not_useful", finding, ms,
});

const skipped = (id: TestId, kind: CheckKind): TestResult => ({
  id, source: "real", status: "skipped", probability: null, sign: "not_useful", finding: consentFinding(kind), ms: 0,
});
