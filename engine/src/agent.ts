// The agent: a small decision policy, not a chatbot (CLAUDE.md section 5).
// It picks the most useful test that applies and is allowed, runs it, records why, and repeats
// until a rule gives an answer, no test is left, the time budget runs out, or the page stops it.

import type { Report, Step, TestId, TestResult } from "@dfd/contract";
import { decide, manipulatedCause } from "./answer";
import { callWords } from "./call/room";
import { isPlainError } from "./errors";
import { agreeingTests, channelLikelihood, combinedLikelihood, findResult, isUsable } from "./evidence";
import { buildReport } from "./report";
import { ANSWER, LIVE_TIME_BUDGET_MS, LIVE_VOICE_EXTRA_MS, STABILITY, TESTS, TIME_BUDGET_MS } from "./thresholds";
import { type CheckKind, badResultFinding, consentFinding, consentWhy, failedFinding, timeoutFinding, whyText } from "./words";

/**
 * Runs one test and returns its result. Supplied by the app: the photo model, the server client, the live check.
 * The agent aborts the signal when it stops waiting (the time is up or the check was stopped). The runner should
 * then stop its work and show nothing more. A runner may ignore the signal: the agent moves on either way.
 * A runner that throws a PlainError (errors.ts) gets its sentence as the step's finding.
 */
export type Runner = (signal?: AbortSignal) => Promise<TestResult>;

export interface AgentInput {
  kind: CheckKind;
  /** The user agreed to send this media to our server. */
  consent: boolean;
  /** The media shows a face. */
  hasFace: boolean;
  /** SHA-256 of the original file, or null for a live call. */
  sha256: string | null;
  /**
   * Tests that exist so far. A test with no runner is not part of this check, except the face test:
   * with a face and the user's consent it must run, so a missing face runner is recorded as a failed step.
   */
  runners: Partial<Record<TestId, Runner>>;
  /**
   * Abort to stop the check, for example when the user hangs up. The test running now is stopped and recorded
   * as not finished, no other test starts, and the report still comes back. Abort with a PlainError, such as the
   * call's reason for ending, and its sentence becomes the stopped test's finding.
   */
  signal?: AbortSignal;
  /** Called after each step is recorded, skipped ones included, with the likelihood after it. Errors are ignored. */
  onStep?: (step: Step, likelihood: number) => void;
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
  const { kind } = input;
  const now = input.now ?? (() => Date.now());
  const started = now();
  const budgetMs = kind === "live" ? LIVE_TIME_BUDGET_MS + (voiceWillRun(input) ? LIVE_VOICE_EXTRA_MS : 0) : TIME_BUDGET_MS;
  const steps: Step[] = [];
  const results = (): TestResult[] => steps.map((s) => s.result);
  const record = (step: Step): void => {
    steps.push(step);
    notify(input.onStep, step);
  };
  let timedOut = false;
  let notReached: TestId[] = [];
  let noTestLeft = false;
  let stopped = false;

  for (;;) {
    const done = results();
    if (shouldStop(done, kind)) break;
    const open = openTests(input, done);
    if (open.length === 0) {
      noTestLeft = true;
      break;
    }
    if (input.signal?.aborted) {
      stopped = true;
      notReached = open;
      break;
    }
    const remainingMs = budgetMs - (now() - started);
    const fits = open.filter((t) => TESTS[t].seconds * 1000 <= remainingMs);
    if (fits.length === 0) {
      timedOut = true;
      notReached = open;
      break;
    }
    const test = pickTest(fits, done);
    const outcome = await runOne(test, input.runners[test] as Runner, remainingMs, now, input.signal);
    if (outcome.timedOut) timedOut = true;
    record({
      test,
      why: whyText(test, kind),
      result: outcome.result,
      likelihoodAfter: combinedLikelihood([...done, outcome.result], kind),
    });
  }

  // A face with consent needs the face test (CLAUDE.md section 5). If the page gave no runner for it,
  // say so in the step log instead of leaving it out.
  if (noTestLeft && faceTestHasNoRunner(input, results())) {
    record({
      test: "face_swap",
      why: whyText("face_swap", kind),
      result: failed("face_swap", 0, failedFinding),
      likelihoodAfter: combinedLikelihood(results(), kind),
    });
  }

  // Record tests the user did not allow, so the report says what was left out.
  const ran = results();
  const refused = ALL_TESTS.filter((t) => applies(t, input, ran) && !allowed(t, input));
  const likelihoodNow = combinedLikelihood(ran, kind);
  for (const test of refused) {
    record({ test, why: consentWhy(kind), result: skipped(test, kind), likelihoodAfter: likelihoodNow });
  }

  const decision = decide({
    kind,
    results: results(),
    refused,
    notReached,
    hasFace: input.hasFace,
    consent: input.consent,
    timedOut,
    stopped,
    personLeft: kind === "live" && personLeft(input.signal, results()),
  });

  return buildReport({
    id: input.id ?? crypto.randomUUID(),
    createdAt: input.createdAt ?? new Date(now()).toISOString(),
    kind,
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

function shouldStop(done: readonly TestResult[], kind: CheckKind): boolean {
  const gateFailed = done.some((r) => TESTS[r.id].gate && r.sign === "not_useful");
  return gateFailed || manipulatedCause(done, kind) !== null;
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

/** A live check gets the voice test's extra time only when it can run: allowed, and the page gave its runner. */
const voiceWillRun = (input: AgentInput): boolean => allowed("voice", input) && input.runners.voice !== undefined;

const faceTestHasNoRunner = (input: AgentInput, done: readonly TestResult[]): boolean =>
  applies("face_swap", input, done) &&
  allowed("face_swap", input) &&
  input.runners.face_swap === undefined &&
  !done.some((r) => r.id === "face_swap");

/**
 * Tests that can run next. A test that needs another runs only once that one has finished with something
 * to build on: done, and not "not useful". So when the live check sees no face while the person looks at
 * the camera, the head turn and hand moves are not asked for, and the check ends there.
 */
function openTests(input: AgentInput, done: readonly TestResult[]): TestId[] {
  const hasRun = (t: TestId) => done.some((r) => r.id === t);
  const gaveSomething = (t: TestId) => done.some((r) => r.id === t && r.status === "done" && r.sign !== "not_useful");
  const available = (t: TestId) => applies(t, input, done) && allowed(t, input) && input.runners[t] !== undefined;
  return ALL_TESTS.filter(
    (t) => available(t) && !hasRun(t) && TESTS[t].requires.every((p) => gaveSomething(p) || !available(p)),
  );
}

function pickTest(candidates: readonly TestId[], done: readonly TestResult[]): TestId {
  const gate = candidates.find((t) => TESTS[t].gate) ?? candidates.find((t) => TESTS[t].early === true);
  if (gate) return gate;
  let best = candidates[0] as TestId;
  for (const t of candidates) if (usefulness(t, done) > usefulness(best, done)) best = t;
  return best;
}

/** Runs one test, stopping it at the time limit or when the page stops the check. */
async function runOne(
  test: TestId,
  runner: Runner,
  remainingMs: number,
  now: () => number,
  stop: AbortSignal | undefined,
): Promise<{ result: TestResult; timedOut: boolean }> {
  const t0 = now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onStop: (() => void) | undefined;
  const cut = new Promise<"timeout" | "stopped">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), remainingMs);
    onStop = () => resolve("stopped");
    stop?.addEventListener("abort", onStop, { once: true });
  });
  const running = Promise.resolve().then(() => runner(controller.signal));
  running.catch(() => undefined); // a runner that fails after it was stopped must not become an unhandled error
  try {
    const outcome = await Promise.race([running, cut]);
    if (outcome === "timeout" || outcome === "stopped") {
      controller.abort(); // tell the runner to stop: no more frames, prompts or uploads
      return outcome === "timeout"
        ? { result: failed(test, now() - t0, timeoutFinding), timedOut: true }
        : { result: failed(test, now() - t0, plainFinding(stop?.reason)), timedOut: false };
    }
    if (!isValidResult(outcome)) return { result: failed(test, now() - t0, badResultFinding), timedOut: false };
    return { result: { ...outcome, id: test }, timedOut: false };
  } catch (error) {
    return { result: failed(test, now() - t0, plainFinding(error)), timedOut: false };
  } finally {
    clearTimeout(timer);
    if (onStop) stop?.removeEventListener("abort", onStop);
  }
}

/**
 * The other person left the live call: the page stopped the check with the call's reason, or a move failed
 * with it. "The call was cut off" is a connection problem, not this.
 */
function personLeft(signal: AbortSignal | undefined, results: readonly TestResult[]): boolean {
  const left = (error: unknown): boolean => isPlainError(error) && error.message === callWords.left;
  if (signal?.aborted && left(signal.reason)) return true;
  return results.some((r) => r.status === "failed" && r.finding === callWords.left);
}

/** A PlainError carries a sentence meant for the user; anything else gets the fixed sentence. */
const plainFinding = (error: unknown): string => (isPlainError(error) && error.message.trim() !== "" ? error.message : failedFinding);

/** Tells the page about a step. A page error must never break the check. */
function notify(onStep: AgentInput["onStep"], step: Step): void {
  if (onStep === undefined) return;
  try {
    const out: unknown = onStep(step, step.likelihoodAfter);
    if (out instanceof Promise) out.catch(() => undefined);
  } catch {
    // ignored on purpose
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
