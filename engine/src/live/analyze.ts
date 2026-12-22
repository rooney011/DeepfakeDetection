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

export interface Point {
  x: number;
  y: number;
}

export interface Glitches {
  /** Frames counted: from the first frame with a face to the end. */
  frames: number;
  lost: number;
  jumps: number;
  rate: number;
}

/**
 * Frames where the face vanished, and frames where its box jumped or changed size suddenly.
 * Frames before the first face are not counted at all: the video may still be starting, or the person settling in.
 */
export function glitches(frames: readonly Frame[]): Glitches {
  const first = frames.findIndex((f) => f.face !== null);
  const counted = first < 0 ? [] : frames.slice(first);
  let lost = 0;
  let jumps = 0;
  let previous: Box | null = null;
  for (const frame of counted) {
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
  const rate = counted.length === 0 ? 0 : (lost + jumps) / counted.length;
  return { frames: counted.length, lost, jumps, rate };
}

/** Starting guess: the glitch rate mapped to a chance of a swapped face. */
export function glitchProbability(rate: number): number {
  return 1 / (1 + Math.exp(-LIVE.glitchSlope * (rate - LIVE.glitchAtHalf)));
}

/**
 * Whether any hand has at least 30% of its points inside the face box.
 * The points and the box must use the same units: the tracker passes both as shares of the video's width and height.
 */
export function handCoversFace(hands: readonly (readonly Point[])[], face: Box): boolean {
  const inside = (p: Point) => p.x >= face.x && p.x <= face.x + face.w && p.y >= face.y && p.y <= face.y + face.h;
  return hands.some((hand) => hand.length > 0 && hand.filter(inside).length / hand.length >= LIVE.handShare);
}

/**
 * Where the head rests: the median yaw of the frames with a face, or 0 (the camera's axis) when there is none.
 * The live_look runner takes it from the look move, and the head turn is measured from it.
 */
export function restingYaw(frames: readonly Frame[]): number {
  const yaws = frames.flatMap((f) => (f.face && f.yaw !== null && Number.isFinite(f.yaw) ? [f.yaw] : [])).sort((a, b) => a - b);
  if (yaws.length === 0) return 0;
  const middle = Math.floor(yaws.length / 2);
  return yaws.length % 2 === 1 ? (yaws[middle] ?? 0) : ((yaws[middle - 1] ?? 0) + (yaws[middle] ?? 0)) / 2;
}

/** Degrees the head is turned away from where it rests. A frame with no yaw counts as not turned. */
const turnedBy = (frame: Frame, restYaw: number): number => (frame.yaw === null ? 0 : Math.abs(frame.yaw - restYaw));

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

/**
 * live_turn: did the head turn past the angle from where it rests (restYaw, from the look move),
 * and did the face hold together while it turned?
 */
export function analyzeTurn(frames: readonly Frame[], restYaw = 0): TestResult {
  const widest = Math.max(0, ...frames.map((f) => turnedBy(f, restYaw)));
  if (widest < LIVE.turnDegrees) return result("live_turn", null, liveWords.didNotTurn, span(frames), true);
  const p = glitchProbability(glitches(frames).rate);
  return result("live_turn", p, moveFinding(p), span(frames));
}

/**
 * The hand move's glitch rate, or null when no hand covered the face. Jumps of the face box from one frame
 * before the hand arrives to one after it leaves, per frame in that window, so the arrival and exit count too.
 * A covered real face may vanish: that is expected, so only jumps count. fit.ts uses the same number.
 */
export function handRate(frames: readonly Frame[]): number | null {
  const covered = frames.findIndex((f) => f.handOverFace);
  if (covered < 0) return null;
  const last = frames.length - 1 - [...frames].reverse().findIndex((f) => f.handOverFace);
  const during = frames.slice(Math.max(0, covered - 1), Math.min(frames.length, last + 2));
  const { jumps } = glitches(during.filter((f) => f.face));
  return jumps / during.length;
}

/** live_hand: while a hand is over the face, a real face is simply covered; a swapped face often breaks. */
export function analyzeHand(frames: readonly Frame[]): TestResult {
  const rate = handRate(frames);
  if (rate === null) return result("live_hand", null, liveWords.noHand, span(frames), true);
  // The tracker looks for a hand against the last face it saw, even one from an earlier move.
  // With no face in this move there is nothing to judge.
  if (!frames.some((f) => f.face)) return result("live_hand", null, liveWords.noFace, span(frames), true);
  const p = glitchProbability(rate);
  return result("live_hand", p, moveFinding(p), span(frames));
}

// When each move is complete, so the collector can stop early.

export const lookDone = (frames: readonly Frame[]): boolean => frames.filter((f) => f.face).length >= LIVE.lookFrames;

/** Turned past the angle from where the head rests (restYaw), and back near it. */
export const turnDone = (frames: readonly Frame[], restYaw = 0): boolean => {
  const last = frames.at(-1);
  return (
    frames.some((f) => turnedBy(f, restYaw) >= LIVE.turnDegrees) &&
    last !== undefined &&
    last.yaw !== null &&
    Math.abs(last.yaw - restYaw) < LIVE.backDegrees
  );
};

/**
 * A hand covered the face, then the face was seen clear of the hand in each of the last
 * LIVE.handClearFrames frames. A face lost under the hand does not end the move, so its exit is watched too.
 */
export const handDone = (frames: readonly Frame[]): boolean => {
  const clear = LIVE.handClearFrames;
  if (frames.length <= clear) return false;
  return frames.slice(-clear).every((f) => f.face !== null && !f.handOverFace) && frames.slice(0, -clear).some((f) => f.handOverFace);
};
