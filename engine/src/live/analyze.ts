// Live check analysis: pure logic over what the tracker saw in each frame (BUILD.md section 6, live check).
// A swapped face has to guess what a turned head or a covering hand looks like, and often flickers or jumps.

import type { TestId, TestResult } from "@dfd/contract";
import { signFor } from "../evidence";
import { LIVE } from "../thresholds";
import { liveWords } from "../words";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the tracker saw in one frame of the received video. */
export interface Frame {
  t: number; // milliseconds
  face: Box | null;
  yaw: number | null; // degrees, 0 = facing the camera
  handOverFace: boolean;
}

export interface Glitches {
  frames: number;
  lost: number;
  jumps: number;
  rate: number;
}

/** Frames where the face vanished, and frames where its box jumped or changed size suddenly. */
export function glitches(frames: readonly Frame[]): Glitches {
  let lost = 0;
  let jumps = 0;
  let previous: Box | null = null;
  for (const frame of frames) {
    if (!frame.face) {
      lost++;
      continue;
    }
    if (previous) {
      const moved = Math.hypot(frame.face.x + frame.face.w / 2 - (previous.x + previous.w / 2), frame.face.y + frame.face.h / 2 - (previous.y + previous.h / 2));
      const resized = Math.abs(frame.face.w - previous.w) / previous.w;
      if (moved / previous.w > LIVE.jumpShare || resized > LIVE.jumpShare) jumps++;
    }
    previous = frame.face;
  }
  const rate = frames.length === 0 ? 0 : (lost + jumps) / frames.length;
  return { frames: frames.length, lost, jumps, rate };
}

/** Starting guess: the glitch rate mapped to a chance of a swapped face. */
export function glitchProbability(rate: number): number {
  return 1 / (1 + Math.exp(-LIVE.glitchSlope * (rate - LIVE.glitchAtHalf)));
}

const result = (id: TestId, probability: number | null, finding: string, ms: number, notUseful = false): TestResult => ({
  id,
  source: LIVE.fitted ? "real" : "sample",
  status: "done",
  probability,
  sign: notUseful || probability === null ? (notUseful ? "not_useful" : "none") : signFor(probability),
  finding,
  ms,
});

const span = (frames: readonly Frame[]) => (frames.length < 2 ? 0 : (frames.at(-1)?.t ?? 0) - (frames[0]?.t ?? 0));

const moveFinding = (p: number) => (p >= 0.6 ? liveWords.manyGlitches : p >= 0.3 ? liveWords.someGlitches : liveWords.steady);

/** live_look: the face while facing the camera. Glitches here are a weak sign; mostly it sets the baseline. */
export function analyzeLook(frames: readonly Frame[]): TestResult {
  const seen = frames.filter((f) => f.face);
  if (seen.length < Math.min(LIVE.lookFrames, frames.length) / 2 || seen.length === 0) {
    return result("live_look", null, liveWords.noFace, span(frames), true);
  }
  return result("live_look", glitchProbability(glitches(frames).rate), liveWords.lookDone, span(frames));
}

/** live_turn: did the head pass the turn angle, and did the face hold together while it turned? */
export function analyzeTurn(frames: readonly Frame[]): TestResult {
  const widest = Math.max(0, ...frames.map((f) => Math.abs(f.yaw ?? 0)));
  if (widest < LIVE.turnDegrees) return result("live_turn", null, liveWords.didNotTurn, span(frames), true);
  const p = glitchProbability(glitches(frames).rate);
  return result("live_turn", p, moveFinding(p), span(frames));
}

/** live_hand: while a hand is over the face, a real face is simply covered; a swapped face often breaks. */
export function analyzeHand(frames: readonly Frame[]): TestResult {
  const covered = frames.findIndex((f) => f.handOverFace);
  if (covered < 0) return result("live_hand", null, liveWords.noHand, span(frames), true);
  // From one frame before the hand arrives to one after it leaves, so the arrival and exit count too.
  const last = frames.length - 1 - [...frames].reverse().findIndex((f) => f.handOverFace);
  const during = frames.slice(Math.max(0, covered - 1), Math.min(frames.length, last + 2));
  // A covered real face may vanish: that is expected, so only jumps count here.
  const { jumps } = glitches(during.filter((f) => f.face));
  const p = glitchProbability(during.length === 0 ? 0 : jumps / during.length);
  return result("live_hand", p, moveFinding(p), span(frames));
}

// When each move is complete, so the collector can stop early.

export const lookDone = (frames: readonly Frame[]): boolean => frames.filter((f) => f.face).length >= LIVE.lookFrames;

/** Turned past the angle, and back near the front. */
export const turnDone = (frames: readonly Frame[]): boolean =>
  frames.some((f) => Math.abs(f.yaw ?? 0) >= LIVE.turnDegrees) && Math.abs(frames.at(-1)?.yaw ?? 90) < 10;

/** A hand covered the face, and has moved away again. */
export const handDone = (frames: readonly Frame[]): boolean =>
  frames.some((f) => f.handOverFace) && frames.at(-1)?.handOverFace === false;
