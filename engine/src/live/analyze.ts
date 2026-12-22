// Live check analysis: pure logic over what the tracker saw in each frame (BUILD.md section 6, live check).
// A swapped face has to guess what a turned head or a covering hand looks like, and often flickers or jumps.

import type { TestId, TestResult } from "@dfd/contract";
import { signFor } from "../evidence";
import { LIMIT_TOLERANCE, LIVE } from "../thresholds";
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
   * How different the picture inside the face box looks from the face just before the hand came: 1 minus the
   * correlation of two small grey thumbnails, 0 = the same. Left out or null when there is nothing to compare,
   * as in frames saved before 22 Dec, or when the face is found with its head posed differently (see FaceBefore).
   */
  faceChange?: number | null;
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

/** The face box moved more than LIVE.jumpShare of its width, or changed size by more, since the earlier frame. */
function jumped(earlier: Frame & { face: Box }, frame: Frame & { face: Box }): boolean {
  const previous = inPixelsOf(earlier, frame);
  const moved = Math.hypot(frame.face.x + frame.face.w / 2 - (previous.x + previous.w / 2), frame.face.y + frame.face.h / 2 - (previous.y + previous.h / 2));
  const resized = Math.abs(frame.face.w - previous.w) / previous.w;
  return moved / previous.w > LIVE.jumpShare || resized > LIVE.jumpShare;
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
    if (previousFrame && jumped(previousFrame, frame as Frame & { face: Box })) jumps++;
    previousFrame = { ...frame, face: frame.face };
  }
  const rate = counted.length === 0 ? 0 : (lost + jumps) / counted.length;
  return { frames: counted.length, lost, jumps, rate };
}

/** Side of the grey thumbnail used to see whether the face is hidden. */
export const THUMB_SIDE = 12;

/**
 * A THUMB_SIDE x THUMB_SIDE grey thumbnail from RGBA pixels of a square crop `side` pixels wide, `side` a multiple
 * of THUMB_SIDE. Each cell is the average of its block, which smooths away the noise of a compressed call.
 */
export function greyThumbnail(rgba: ArrayLike<number>, side: number): Float64Array {
  const block = side / THUMB_SIDE;
  const out = new Float64Array(THUMB_SIDE * THUMB_SIDE);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = (y * side + x) * 4;
      const grey = 0.299 * (rgba[i] ?? 0) + 0.587 * (rgba[i + 1] ?? 0) + 0.114 * (rgba[i + 2] ?? 0);
      const cell = Math.floor(y / block) * THUMB_SIDE + Math.floor(x / block);
      out[cell] = (out[cell] ?? 0) + grey;
    }
  }
  for (let c = 0; c < out.length; c++) out[c] = (out[c] ?? 0) / (block * block);
  return out;
}

/**
 * How different two thumbnails look: 1 minus their correlation, from 0 (the same) to 1. Brighter or darker light
 * does not count. A thumbnail with almost no detail, such as a palm filling the box, counts as fully changed.
 */
export function pictureChange(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i] ?? 0;
    mb += b[i] ?? 0;
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    const da = (a[i] ?? 0) - ma;
    const db = (b[i] ?? 0) - mb;
    sab += da * db;
    saa += da * da;
    sbb += db * db;
  }
  const flat = 3 * 3 * n; // a standard deviation under 3 grey levels
  if (saa < flat || sbb < flat) return 1;
  return Math.min(1, Math.max(0, 1 - sab / Math.sqrt(saa * sbb)));
}

/**
 * Degrees between the head poses in two of MediaPipe's facial transformation matrices (4 x 4, column-major): the angle
 * of the one rotation that turns one pose into the other, so roll, pitch and yaw all count. Scale is taken out first.
 * NaN when a matrix is too short or has an empty or unreadable column.
 */
export function poseAngle(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length < 11 || b.length < 11) return Number.NaN;
  let trace = 0;
  for (let c = 0; c < 3; c++) {
    let aa = 0;
    let bb = 0;
    let ab = 0;
    for (let r = 0; r < 3; r++) {
      const x = a[c * 4 + r] ?? Number.NaN;
      const y = b[c * 4 + r] ?? Number.NaN;
      aa += x * x;
      bb += y * y;
      ab += x * y;
    }
    if (!(aa > 0 && bb > 0 && Number.isFinite(aa) && Number.isFinite(bb))) return Number.NaN;
    trace += ab / Math.sqrt(aa * bb);
  }
  return (Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2))) * 180) / Math.PI;
}

/** What the tracker reads in one frame of the hand move, for FaceBefore.step. */
export interface FaceView {
  /** The grey thumbnail where the face is, or was last seen. Null if it could not be read. */
  now: Float64Array | null;
  /** This frame's facial transformation matrix, or null if the tracker gave none. */
  pose: ArrayLike<number> | null;
  faceFound: boolean;
  handOverFace: boolean;
}

/**
 * The face from before the hand, which each frame of the hand move is compared with to give Frame.faceChange.
 * A head that tilts or turns by 10 degrees changes the picture as much as a hand does (LIVE.poseDegrees), so:
 * - a frame where the face is found at a pose more than LIVE.poseDegrees from that face's, or with no pose, gives
 *   null: unknown, never hidden;
 * - a frame with no face is compared as it is. A face the tracker lost already counts as hidden;
 * - only a frame with the face found and no hand replaces that face: at once when the pose is the same and the picture
 *   changed by less than LIVE.hiddenChange; when the pose is not the same, after LIVE.handClearFrames such frames in a
 *   row, so it follows a head that tilted and stayed tilted. A frame at the same pose whose picture changed by
 *   LIVE.hiddenChange or more never replaces it: the hand tracker may have missed a hand there.
 */
export class FaceBefore {
  private face: { thumb: Float64Array; pose: number[] | null } | null = null;
  /** Frames in a row with the face found, no hand, and a pose not the same as the face's. */
  private posedApart = 0;

  /** This frame's picture change against the face from before the hand, or null when unknown. */
  step({ now, pose, faceFound, handOverFace }: FaceView): number | null {
    const before = this.face;
    const samePose =
      before !== null && before.pose !== null && pose !== null && poseAngle(before.pose, pose) <= LIVE.poseDegrees + LIMIT_TOLERANCE;
    const change = now && before && (samePose || !faceFound) ? pictureChange(before.thumb, now) : null;
    if (!(now && faceFound && !handOverFace)) {
      this.posedApart = 0;
    } else if (!before) {
      this.keep(now, pose);
    } else if (samePose) {
      this.posedApart = 0;
      if (change !== null && change < LIVE.hiddenChange) this.keep(now, pose);
    } else if (++this.posedApart >= LIVE.handClearFrames) {
      this.keep(now, pose);
    }
    return change;
  }

  /** Forget the face: the next hand move starts afresh. */
  reset(): void {
    this.face = null;
    this.posedApart = 0;
  }

  private keep(thumb: Float64Array, pose: ArrayLike<number> | null): void {
    this.face = { thumb, pose: pose === null ? null : Array.from(pose) };
    this.posedApart = 0;
  }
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

/** The face is hidden in this frame: the tracker lost it, or its picture changed enough (LIVE.hiddenChange). */
export const faceHidden = (frame: Frame): boolean =>
  frame.face === null || (typeof frame.faceChange === "number" && frame.faceChange >= LIVE.hiddenChange - LIMIT_TOLERANCE);

/**
 * True when a hand passed across the face: it was over the face in at least LIVE.handCoverFrames frames in a row, and
 * in at least LIVE.hiddenFrames frames of that pass the face was hidden (see faceHidden) or its box jumped. The pass
 * runs from the frame before those hand frames until the face is seen again with no hand on it, so a face lost under
 * a hand the tracker no longer finds still counts.
 * A hand found by mistake on a still face (a noisy call can show one for several frames), one stray frame, or fingers
 * resting on the cheek is not a hand passing across the face (team decision, 22 Dec). A swapped face drawn cleanly
 * over the hand, with no glitch, does not count either: it gives "did not follow", a warning, not a steady result.
 */
function handCovered(frames: readonly Frame[]): boolean {
  let i = 0;
  while (i < frames.length) {
    if (!frames[i]?.handOverFace) {
      i++;
      continue;
    }
    let end = i;
    while (frames[end]?.handOverFace) end++;
    if (end - i >= LIVE.handCoverFrames) {
      let hidden = 0;
      let seen = lastFaceBefore(frames, i);
      for (let k = i; k < frames.length; k++) {
        const frame = frames[k] as Frame;
        if (k >= end && (frame.face !== null || frame.handOverFace)) break; // seen again, or a new run starts
        const glitch = frame.face !== null && seen !== null && jumped(seen, frame as Frame & { face: Box });
        if ((faceHidden(frame) || glitch) && ++hidden >= LIVE.hiddenFrames) return true;
        if (frame.face) seen = frame as Frame & { face: Box };
      }
    }
    i = end;
  }
  return false;
}

/** The last frame with a face before index `i`, or null. */
function lastFaceBefore(frames: readonly Frame[], i: number): (Frame & { face: Box }) | null {
  for (let k = i - 1; k >= 0; k--) {
    const frame = frames[k] as Frame;
    if (frame.face) return frame as Frame & { face: Box };
  }
  return null;
}

/**
 * The hand move's glitch rate, or null when the move gives nothing to judge: no hand passed across the face (see
 * handCovered), or the face was never seen again after the hand left.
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
 * A hand passed across the face, hiding it (see handCovered), then the face was seen clear of the hand
 * in each of the last LIVE.handClearFrames frames. A face lost under the hand does not end the move, so its exit is
 * watched too.
 */
export const handDone = (frames: readonly Frame[]): boolean => {
  const clear = LIVE.handClearFrames;
  if (frames.length <= clear) return false;
  return frames.slice(-clear).every((f) => f.face !== null && !f.handOverFace) && handCovered(frames.slice(0, -clear));
};
