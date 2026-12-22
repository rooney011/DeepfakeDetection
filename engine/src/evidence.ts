// Evidence engine: turns test results into one likelihood (CLAUDE.md section 5).

import type { Kind, TestId, TestResult } from "@dfd/contract";
import { type Channel, PROBABILITY_FLOOR, SIGN, STABILITY, START_LIKELIHOOD, TESTS } from "./thresholds";

export const logit = (p: number): number => {
  const q = Math.min(1 - PROBABILITY_FLOOR, Math.max(PROBABILITY_FLOOR, p));
  return Math.log(q / (1 - q));
};

export const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

export const findResult = (results: readonly TestResult[], id: TestId): TestResult | undefined =>
  results.find((r) => r.id === id);

/** A result that can count as evidence: it finished, it is useful, and it has a probability. */
export type UsableResult = TestResult & { probability: number };
export const isUsable = (r: TestResult | undefined): r is UsableResult =>
  r !== undefined && r.status === "done" && r.sign !== "not_useful" && r.probability !== null;

/** For tests that produce a calibrated probability and need a sign to go with it. */
export function signFor(probability: number): TestResult["sign"] {
  if (probability >= SIGN.strongAt) return "strong_fake";
  if (probability >= SIGN.weakAt) return "weak_fake";
  return "none";
}

export type StabilityStatus = "held" | "broke" | "not_checked";

/**
 * Whether the photo sign survived a small change. Reads the stability score even when the
 * stability result says not_useful, because that is how it reports a broken sign.
 */
export function stabilityStatus(results: readonly TestResult[]): StabilityStatus {
  const photo = findResult(results, "photo");
  const stability = findResult(results, "stability");
  if (!isUsable(photo) || photo.probability <= STABILITY.firstAbove) return "not_checked";
  if (stability?.status !== "done" || stability.probability === null) return "not_checked";
  return stability.probability < STABILITY.secondBelow ? "broke" : "held";
}

export interface Contribution {
  test: TestId;
  channel: Channel;
  logOdds: number;
}

/** Log-odds each useful test adds, times its weight. A broken stability test cancels the photo sign. */
export function contributions(results: readonly TestResult[]): Contribution[] {
  const photoCancelled = stabilityStatus(results) === "broke";
  const out: Contribution[] = [];
  for (const r of results) {
    const spec = TESTS[r.id];
    if (spec.weight === 0 || !isUsable(r)) continue;
    if (r.id === "photo" && photoCancelled) continue;
    out.push({ test: r.id, channel: spec.channel, logOdds: spec.weight * logit(r.probability) });
  }
  return out;
}

/** Likelihood from one channel's tests, starting at 50%. */
export function channelLikelihood(results: readonly TestResult[], channel: Channel): number {
  const sum = contributions(results)
    .filter((c) => c.channel === channel)
    .reduce((total, c) => total + c.logOdds, logit(START_LIKELIHOOD));
  return sigmoid(sum);
}

/**
 * The channels a kind of check covers: those of every test that applies to it. A video has picture and sound.
 * A test that is only an extra for this kind (TestSpec.extraFor, the voice test in a live check) adds no channel
 * here: its channel counts once it gave a result.
 */
export function channelsFor(kind: Kind): Channel[] {
  const channels = new Set<Channel>();
  for (const spec of Object.values(TESTS)) {
    if (spec.kinds.includes(kind) && !(spec.extraFor?.includes(kind) ?? false)) channels.add(spec.channel);
  }
  return [...channels];
}

/**
 * The report's likelihood: the highest channel, or 50% before any evidence.
 * Given the kind of check, every channel that kind covers counts, and a channel with no evidence stays at 50%.
 * So a low voice score cannot clear a video whose frames nothing has scored (CLAUDE.md section 5).
 */
export function combinedLikelihood(results: readonly TestResult[], kind?: Kind): number {
  const channels = new Set(contributions(results).map((c) => c.channel));
  if (kind !== undefined) for (const channel of channelsFor(kind)) channels.add(channel);
  if (channels.size === 0) return START_LIKELIHOOD;
  return Math.max(...[...channels].map((channel) => channelLikelihood(results, channel)));
}

/** Tests that show a fake sign. If the photo shows one and the stability test held, stability counts too. */
export function agreeingTests(results: readonly TestResult[]): TestId[] {
  const stability = stabilityStatus(results);
  const tests = results
    .filter((r): r is UsableResult => TESTS[r.id].weight > 0 && isUsable(r))
    .filter((r) => r.probability > 0.5 && (r.sign === "strong_fake" || r.sign === "weak_fake"))
    .filter((r) => !(r.id === "photo" && stability === "broke"))
    .map((r) => r.id);
  if (stability === "held" && tests.includes("photo")) tests.push("stability");
  return tests;
}
