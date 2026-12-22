// Fit the live check limits LIVE.glitchAtHalf and LIVE.glitchSlope (thresholds.ts) on our own labelled sessions,
// so live results can stop being samples (CLAUDE.md section 10). Pure: no Node modules, so it runs anywhere.
//
// Each session is what dev/live.html saves: { live_look: Frame[], live_turn: Frame[], live_hand: Frame[] }.
// Every finished move gives one glitch rate, worked out exactly as analyzeTurn and analyzeHand do.
// A one-variable logistic regression (rate -> swapped) then gives the two limits.

import { type Frame, analyzeHand, analyzeLook, analyzeTurn, glitches } from "./analyze";

export type LiveLabel = "real" | "swapped";
export type LiveStep = "live_look" | "live_turn" | "live_hand";

export const LIVE_STEPS: readonly LiveStep[] = ["live_look", "live_turn", "live_hand"];

export interface LabelledSession {
  label: LiveLabel;
  /** The frames of each move, as dev/live.html saves them. A missing move is skipped. */
  frames: Partial<Record<LiveStep, readonly Frame[]>>;
  /** Optional, only used in messages. */
  name?: string;
}

export interface FitOptions {
  /**
   * Moves whose glitch rates are pooled into the one fit. Default: the head turn and the hand,
   * where a swapped face has to guess. Facing the camera mostly sets a baseline, so it is reported but not pooled.
   */
  steps?: readonly LiveStep[];
  /**
   * Keeps the slope finite and modest when there are few sessions or they do not overlap at all
   * (ridge penalty on the slope, measured on the standardised rate). 0 turns it off. Default 1.
   */
  penalty?: number;
}

export interface StepFit {
  /** Sessions where this move was finished, so it gave a rate. */
  n_real: number;
  n_swapped: number;
  meanRateReal: number | null;
  meanRateSwapped: number | null;
  /** Null when either label has fewer than 3 rates, or all rates are the same. */
  auc: number | null;
  glitchAtHalf: number | null;
  glitchSlope: number | null;
}

export interface LiveFit {
  /** Paste into LIVE in thresholds.ts. */
  glitchAtHalf: number;
  glitchSlope: number;
  /** Chance a random swapped move glitches more than a random real one. 1 = always apart, 0.5 = a coin toss. */
  auc: number;
  perStep: Record<LiveStep, StepFit>;
  /** Sessions that gave at least one rate to the pooled fit. */
  n_real: number;
  n_swapped: number;
  /** Rates in the pooled fit: one per finished move per session. */
  points: number;
  steps: LiveStep[];
  /** Plain warnings: weak separation, few sessions, skipped sessions. Empty when all looks fine. */
  warnings: string[];
}

export const MIN_SESSIONS_PER_LABEL = 3;
/** Below this AUC, the separation is called weak. */
export const WEAK_AUC = 0.8;
/** Below this many sessions of either label, the numbers are called rough. */
const FEW_SESSIONS = 10;

/**
 * The glitch rate the analysis would use for this move, or null when the move was not finished
 * (the analysis would call it not useful). Mirrors analyzeLook, analyzeTurn and analyzeHand in analyze.ts.
 */
export function stepRate(step: LiveStep, frames: readonly Frame[]): number | null {
  if (step === "live_look") {
    return analyzeLook(frames).sign === "not_useful" ? null : glitches(frames).rate;
  }
  if (step === "live_turn") {
    return analyzeTurn(frames).sign === "not_useful" ? null : glitches(frames).rate;
  }
  if (analyzeHand(frames).sign === "not_useful") return null;
  // Same window and count as analyzeHand: one frame before the hand arrives to one after it leaves, jumps only.
  const covered = frames.findIndex((f) => f.handOverFace);
  const last = frames.length - 1 - [...frames].reverse().findIndex((f) => f.handOverFace);
  const during = frames.slice(Math.max(0, covered - 1), Math.min(frames.length, last + 2));
  const { jumps } = glitches(during.filter((f) => f.face));
  return during.length === 0 ? 0 : jumps / during.length;
}

/** Mann-Whitney AUC: how often a swapped rate is above a real one, ties counting half. */
export function auc(real: readonly number[], swapped: readonly number[]): number {
  if (real.length === 0 || swapped.length === 0) return Number.NaN;
  let wins = 0;
  for (const s of swapped) for (const r of real) wins += s > r ? 1 : s === r ? 0.5 : 0;
  return wins / (real.length * swapped.length);
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));
const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * One-variable logistic regression, p(swapped) = 1 / (1 + exp(-slope * (rate - atHalf))), by Newton's method.
 * The rate is standardised first and the slope gets a ridge penalty, so the answer stays finite when the
 * labels do not overlap. Throws when every rate is the same.
 */
export function fitLogistic(x: readonly number[], y: readonly (0 | 1)[], penalty = 1): { atHalf: number; slope: number } {
  if (x.length !== y.length || x.length === 0) throw new Error("Need the same number of rates and labels, and at least one.");
  const m = mean(x);
  const s = Math.sqrt(mean(x.map((v) => (v - m) ** 2)));
  if (!(s > 1e-12)) throw new Error(`Every rate is the same (${m}), so there is nothing to fit.`);
  const z = x.map((v) => (v - m) / s);

  // Penalised negative log-likelihood of intercept a and slope b on the standardised rate.
  const loss = (a: number, b: number): number => {
    let total = (penalty / 2) * b * b;
    z.forEach((zi, i) => {
      const t = a + b * zi;
      // log(1 + exp(t)) without overflow, minus y * t
      total += Math.max(t, 0) + Math.log1p(Math.exp(-Math.abs(t))) - (y[i] ?? 0) * t;
    });
    return total;
  };

  let a = 0;
  let b = 0;
  for (let iteration = 0; iteration < 200; iteration++) {
    let ga = 0;
    let gb = penalty * b;
    let haa = 1e-9;
    let hab = 0;
    let hbb = penalty + 1e-9;
    z.forEach((zi, i) => {
      const p = sigmoid(a + b * zi);
      const w = p * (1 - p);
      ga += p - (y[i] ?? 0);
      gb += (p - (y[i] ?? 0)) * zi;
      haa += w;
      hab += w * zi;
      hbb += w * zi * zi;
    });
    const det = haa * hbb - hab * hab;
    let da = (hbb * ga - hab * gb) / det;
    let db = (haa * gb - hab * ga) / det;
    // Step halving keeps each step downhill even far from the answer.
    const before = loss(a, b);
    let step = 1;
    while (step > 1e-8 && loss(a - step * da, b - step * db) > before) step /= 2;
    da *= step;
    db *= step;
    a -= da;
    b -= db;
    if (Math.abs(da) < 1e-12 && Math.abs(db) < 1e-12) break;
  }

  const slope = b / s;
  return { slope, atHalf: Math.abs(b) < 1e-12 ? m : m - (a * s) / b };
}

function fitStep(real: number[], swapped: number[], penalty: number): StepFit {
  const fit: StepFit = {
    n_real: real.length,
    n_swapped: swapped.length,
    meanRateReal: real.length ? mean(real) : null,
    meanRateSwapped: swapped.length ? mean(swapped) : null,
    auc: null,
    glitchAtHalf: null,
    glitchSlope: null,
  };
  if (real.length < MIN_SESSIONS_PER_LABEL || swapped.length < MIN_SESSIONS_PER_LABEL) return fit;
  fit.auc = auc(real, swapped);
  try {
    const { atHalf, slope } = fitLogistic([...real, ...swapped], [...real.map(() => 0 as const), ...swapped.map(() => 1 as const)], penalty);
    fit.glitchAtHalf = atHalf;
    fit.glitchSlope = slope;
  } catch {
    // every rate the same: leave the fit empty
  }
  return fit;
}

const round = (v: number, digits: number) => Number(v.toFixed(digits));

/**
 * Fit LIVE.glitchAtHalf and LIVE.glitchSlope on labelled sessions.
 * Throws a plain error with fewer than 3 real or 3 swapped sessions that finished a pooled move.
 */
export function fitLiveLimits(sessions: readonly LabelledSession[], options: FitOptions = {}): LiveFit {
  const steps = [...(options.steps ?? (["live_turn", "live_hand"] as const))];
  const penalty = options.penalty ?? 1;
  if (steps.length === 0) throw new Error("Pick at least one move to fit.");

  const rates: Record<LiveStep, { real: number[]; swapped: number[] }> = {
    live_look: { real: [], swapped: [] },
    live_turn: { real: [], swapped: [] },
    live_hand: { real: [], swapped: [] },
  };
  const x: number[] = [];
  const y: (0 | 1)[] = [];
  const used = { real: 0, swapped: 0 };
  const skipped: string[] = [];

  sessions.forEach((session, index) => {
    if (session.label !== "real" && session.label !== "swapped") {
      throw new Error(`Session ${session.name ?? index + 1} has label "${String(session.label)}": use "real" or "swapped".`);
    }
    let gave = false;
    for (const step of LIVE_STEPS) {
      const rate = stepRate(step, session.frames[step] ?? []);
      if (rate === null) continue;
      rates[step][session.label].push(rate);
      if (steps.includes(step)) {
        x.push(rate);
        y.push(session.label === "swapped" ? 1 : 0);
        gave = true;
      }
    }
    if (gave) used[session.label]++;
    else skipped.push(session.name ?? `#${index + 1}`);
  });

  if (used.real < MIN_SESSIONS_PER_LABEL || used.swapped < MIN_SESSIONS_PER_LABEL) {
    throw new Error(
      `Need at least ${MIN_SESSIONS_PER_LABEL} real and ${MIN_SESSIONS_PER_LABEL} swapped sessions with a finished move ` +
        `(${steps.join(", ")}). Got ${used.real} real and ${used.swapped} swapped` +
        (skipped.length ? `; ${skipped.length} session(s) had no finished move.` : "."),
    );
  }

  const { atHalf, slope } = fitLogistic(x, y, penalty);
  const real = x.filter((_, i) => y[i] === 0);
  const swapped = x.filter((_, i) => y[i] === 1);
  const pooledAuc = auc(real, swapped);

  const perStep = Object.fromEntries(LIVE_STEPS.map((step) => [step, fitStep(rates[step].real, rates[step].swapped, penalty)])) as Record<
    LiveStep,
    StepFit
  >;

  const warnings: string[] = [];
  if (slope <= 0) {
    warnings.push("Swapped sessions do not glitch more than real ones. Do not paste these numbers.");
  } else if (pooledAuc < WEAK_AUC) {
    warnings.push(
      `Weak separation: AUC ${round(pooledAuc, 2)} (below ${WEAK_AUC}). The glitch rate does not tell real and swapped sessions apart well. ` +
        "Record more sessions or check the tracker before pasting.",
    );
  }
  if (slope > 0 && Math.max(...real) < Math.min(...swapped) && penalty > 0) {
    warnings.push("Real and swapped rates do not overlap at all, so the slope comes from the safety limit, not the data. More sessions will make it firmer.");
  }
  if (slope > 0 && (atHalf < 0 || atHalf > 1)) {
    warnings.push(`The 50% point (${round(atHalf, 3)}) is outside 0 to 1: a glitch rate can never reach it. Check the recordings.`);
  }
  if (used.real < FEW_SESSIONS || used.swapped < FEW_SESSIONS) {
    warnings.push(`Few sessions: ${used.real} real and ${used.swapped} swapped. Treat these numbers as rough.`);
  }
  if (skipped.length) {
    warnings.push(`Skipped ${skipped.length} session(s) with no finished move: ${skipped.join(", ")}.`);
  }

  return {
    glitchAtHalf: atHalf,
    glitchSlope: slope,
    auc: pooledAuc,
    perStep,
    n_real: used.real,
    n_swapped: used.swapped,
    points: x.length,
    steps,
    warnings,
  };
}
