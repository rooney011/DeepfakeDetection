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
  /**
   * The video's size in pixels when this frame was read, if known. The face box is in these pixels. A call lowers or
   * raises its video size as the connection changes, so glitches() rescales the box between two sizes.
   */
  videoWidth?: number;
  videoHeight?: number;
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
 * The previous frame's face box in the pixels of the current frame. When the video changed size between the two
 * (a call does this as its connection changes), the box is scaled by the same amounts, so a face that held still does
 * not look as if it jumped. Without a size on both frames, the box is used as it is.
 */
function inPixelsOf(previous: Frame & { face: Box }, current: Frame): Box {
  const { videoWidth: w0, videoHeight: h0 } = previous;
  const { videoWidth: w1, videoHeight: h1 } = current;
  if (!w0 || !h0 || !w1 || !h1 || (w0 === w1 && h0 === h1)) return previous.face;
  const sx = w1 / w0;
  const sy = h1 / h0;
  return { x: previous.face.x * sx, y: previous.face.y * sy, w: previous.face.w * sx, h: previous.face.h * sy };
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
  let previousFrame: (Frame & { face: Box }) | null = null;
  for (const frame of counted) {
    if (!frame.face) {
      lost++;
      continue;
    }
    if (previousFrame) {
      const previous = inPixelsOf(previousFrame, frame);
      const moved = Math.hypot(frame.face.x + frame.face.w / 2 - (previous.x + previous.w / 2), frame.face.y + frame.face.h / 2 - (previous.y + previous.h / 2));
      const resized = Math.abs(frame.face.w - previous.w) / previous.w;
      if (moved / previous.w > LIVE.jumpShare || resized > LIVE.jumpShare) jumps++;
    }
    previousFrame = { ...frame, face: frame.face };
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

/** The yaws of the frames with a face, in order. Frames with no face or no usable yaw are left out. */
const yawsOf = (frames: readonly Frame[]): number[] =>
  frames.flatMap((f) => (f.face && f.yaw !== null && Number.isFinite(f.yaw) ? [f.yaw] : []));

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

/** True when LIVE.restFrames yaws in a row, ending at index `end`, lie within LIVE.restSpreadDegrees of each other. */
const steadyAt = (yaws: readonly number[], end: number): boolean => {
  const start = end - LIVE.restFrames + 1;
  if (start < 0) return false;
  const stretch = yaws.slice(start, end + 1);
  return Math.max(...stretch) - Math.min(...stretch) <= LIVE.restSpreadDegrees;
};

/**
 * Where the head rests: the median yaw of the last LIVE.restFrames frames in a row whose yaws agree to within
 * LIVE.restSpreadDegrees. The person may still be looking away when the instruction appears, so the frames before
 * they settle are left out. With no such stretch, the median yaw of every frame with a face; with no yaw at all,
 * 0 (the camera's axis). The live_look runner takes it from the look move, and the head turn is measured from it.
 */
export function restingYaw(frames: readonly Frame[]): number {
  const yaws = yawsOf(frames);
  for (let end = yaws.length - 1; end >= LIVE.restFrames - 1; end--) {
    if (steadyAt(yaws, end)) return median(yaws.slice(end - LIVE.restFrames + 1, end + 1));
  }
  return median(yaws);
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
 * True when the hand was over the face in at least LIVE.handCoverFrames frames in a row. One stray frame, such as a
 * hand found by mistake in a noisy video, or fingers brushing the cheek, is not a hand passing across the face.
 */
function handCovered(frames: readonly Frame[]): boolean {
  let run = 0;
  for (const frame of frames) {
    run = frame.handOverFace ? run + 1 : 0;
    if (run >= LIVE.handCoverFrames) return true;
  }
  return false;
}

/**
 * The hand move's glitch rate, or null when the move gives nothing to judge: the hand never covered the face for
 * LIVE.handCoverFrames frames in a row, or the face was never seen again after the hand left.
 * The window runs from one frame before the hand arrives to the first frame after it leaves where the face is seen
 * again, so the box where the face comes back is compared with the box from before the hand, however long the face
 * stayed lost. Jumps per frame in that window: a covered real face may vanish, which is expected, so only jumps
 * count. fit.ts uses the same number.
 */
export function handRate(frames: readonly Frame[]): number | null {
  if (!handCovered(frames)) return null;
  const covered = frames.findIndex((f) => f.handOverFace);
  const last = frames.length - 1 - [...frames].reverse().findIndex((f) => f.handOverFace);
  const back = frames.findIndex((f, i) => i > last && f.face !== null);
  if (back < 0) return null;
  const during = frames.slice(Math.max(0, covered - 1), back + 1);
  const { jumps } = glitches(during.filter((f) => f.face));
  return jumps / during.length;
}

/** live_hand: while a hand is over the face, a real face is simply covered; a swapped face often breaks. */
export function analyzeHand(frames: readonly Frame[]): TestResult {
  if (!handCovered(frames)) return result("live_hand", null, liveWords.noHand, span(frames), true);
  // The tracker looks for a hand against the last face it saw, even one from an earlier move.
  // With no face in this move there is nothing to judge.
  if (!frames.some((f) => f.face)) return result("live_hand", null, liveWords.noFace, span(frames), true);
  // A face that never came back after the hand: the pass was not seen through, so it says nothing either way.
  const rate = handRate(frames);
  if (rate === null) return result("live_hand", null, liveWords.noHand, span(frames), true);
  const p = glitchProbability(rate);
  return result("live_hand", p, moveFinding(p), span(frames));
}

// When each move is complete, so the collector can stop early.

/**
 * Enough frames with a face, and the head has settled: the last LIVE.restFrames yaws agree to within
 * LIVE.restSpreadDegrees, so restingYaw has a resting stretch to use. With no yaw at all, enough frames is enough.
 */
export const lookDone = (frames: readonly Frame[]): boolean => {
  if (frames.filter((f) => f.face).length < LIVE.lookFrames) return false;
  const yaws = yawsOf(frames);
  return yaws.length === 0 || steadyAt(yaws, yaws.length - 1);
};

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
 * A hand covered the face for at least LIVE.handCoverFrames frames in a row, then the face was seen clear of the hand
 * in each of the last LIVE.handClearFrames frames. A face lost under the hand does not end the move, so its exit is
 * watched too.
 */
export const handDone = (frames: readonly Frame[]): boolean => {
  const clear = LIVE.handClearFrames;
  if (frames.length <= clear) return false;
  return frames.slice(-clear).every((f) => f.face !== null && !f.handOverFace) && handCovered(frames.slice(0, -clear));
};
