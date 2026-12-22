import type { TestResult } from "@deepfake/contract";
import { LIVE_THRESHOLDS } from "@deepfake/engine";
import {
  FaceLandmarker,
  FilesetResolver,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";

export interface LiveFrameSample {
  faceDetected: boolean;
  yawDegrees: number;
  faceBoxAreaRatio: number;
  centerX: number;
  centerY: number;
  photoScore: number | null;
  earLeft?: number;
  earRight?: number;
  mouthOpenRatio?: number;
  sharpnessRatio?: number;
}

export interface LiveSessionMeasurements {
  lookFrames: LiveFrameSample[];
  turnFrames: LiveFrameSample[];
  handFrames: LiveFrameSample[];
  turnTimedOut: boolean;
  handTimedOut: boolean;
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

/**
 * Loads @mediapipe/tasks-vision FaceLandmarker using locally served WASM files.
 */
export async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/mediapipe/models/face_landmarker.task",
        },
        runningMode: "VIDEO",
        numFaces: 1,
      });
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

function dist2d(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function singleEyeEar(
  landmarks: readonly NormalizedLandmark[],
  indices: readonly [number, number, number, number, number, number],
): number | undefined {
  const [p1, p2, p3, p4, p5, p6] = indices.map((i) => landmarks[i]);
  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) return undefined;
  const horiz = dist2d(p1, p4);
  if (horiz < 1e-4) return undefined;
  const ear = (dist2d(p2, p6) + dist2d(p3, p5)) / (2 * horiz);
  return Number(ear.toFixed(4));
}

/**
 * Computes left & right Eye Aspect Ratio (EAR) from MediaPipe 478-point contours.
 */
export function estimateEyeAspectRatio(landmarks: readonly NormalizedLandmark[]): {
  earLeft?: number;
  earRight?: number;
  asymmetry: number;
} {
  const earLeft = singleEyeEar(landmarks, [33, 160, 158, 133, 153, 144]);
  const earRight = singleEyeEar(landmarks, [362, 385, 387, 263, 373, 380]);
  const asymmetry =
    earLeft !== undefined && earRight !== undefined
      ? Math.abs(earLeft - earRight)
      : 0;
  return { earLeft, earRight, asymmetry };
}

/**
 * Computes vertical inner-lip opening divided by mouth width (landmarks 13, 14, 61, 291).
 */
export function estimateMouthOpenRatio(
  landmarks: readonly NormalizedLandmark[],
): number | undefined {
  const upper = landmarks[13];
  const lower = landmarks[14];
  const left = landmarks[61];
  const right = landmarks[291];
  if (!upper || !lower || !left || !right) return undefined;
  const width = dist2d(left, right);
  if (width < 1e-4) return undefined;
  return Number((dist2d(upper, lower) / width).toFixed(4));
}

/**
 * Estimates approximate horizontal head yaw in degrees from nose tip (1) and
 * left/right cheek landmarks (234, 454).
 */
export function estimateYawDegrees(landmarks: readonly NormalizedLandmark[]): number {
  const nose = landmarks[1];
  const leftCheek = landmarks[234];
  const rightCheek = landmarks[454];
  if (!nose || !leftCheek || !rightCheek) return 0;

  const midX = (leftCheek.x + rightCheek.x) / 2;
  const halfSpan = Math.max(0.01, Math.abs(rightCheek.x - leftCheek.x) / 2);
  const ratio = Math.max(-1, Math.min(1, (nose.x - midX) / halfSpan));
  return Math.round(ratio * 45);
}

export function extractFrameGeometry(
  landmarks: readonly NormalizedLandmark[],
  photoScore: number | null,
  sharpnessRatio?: number,
): LiveFrameSample {
  if (landmarks.length === 0) {
    return {
      faceDetected: false,
      yawDegrees: 0,
      faceBoxAreaRatio: 0,
      centerX: 0,
      centerY: 0,
      photoScore,
    };
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const pt of landmarks) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const { earLeft, earRight } = estimateEyeAspectRatio(landmarks);
  const mouthOpenRatio = estimateMouthOpenRatio(landmarks);

  return {
    faceDetected: true,
    yawDegrees: estimateYawDegrees(landmarks),
    faceBoxAreaRatio: Math.max(0, (maxX - minX) * (maxY - minY)),
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    photoScore,
    earLeft,
    earRight,
    mouthOpenRatio,
    sharpnessRatio,
  };
}

function averageScore(frames: readonly LiveFrameSample[]): number | null {
  const valid = frames
    .map((f) => f.photoScore)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function countJumps(frames: readonly LiveFrameSample[]): number {
  let jumps = 0;
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1];
    const curr = frames[i];
    if (!prev.faceDetected || !curr.faceDetected) continue;
    const dist = Math.hypot(curr.centerX - prev.centerX, curr.centerY - prev.centerY);
    if (dist > LIVE_THRESHOLDS.faceJumpMaxRatio) {
      jumps += 1;
    }
  }
  return jumps;
}

/**
 * Measures high-frequency face center jitter (2nd-order acceleration normalized by face scale)
 * so steady head turning is ignored while swimming/jittering swaps stand out.
 */
export function computeLandmarkJitter(frames: readonly LiveFrameSample[]): number {
  const valid = frames.filter((f) => f.faceDetected);
  if (valid.length < 3) return 0;

  let sumSq = 0;
  let count = 0;
  for (let i = 1; i < valid.length - 1; i++) {
    const prev = valid[i - 1];
    const curr = valid[i];
    const next = valid[i + 1];
    const scale = Math.max(0.1, Math.sqrt(curr.faceBoxAreaRatio));
    const ax = (next.centerX - 2 * curr.centerX + prev.centerX) / scale;
    const ay = (next.centerY - 2 * curr.centerY + prev.centerY) / scale;
    sumSq += ax * ax + ay * ay;
    count += 1;
  }

  return count > 0 ? Number(Math.sqrt(sumSq / count).toFixed(4)) : 0;
}

function hasSharpnessMismatch(frames: readonly LiveFrameSample[]): boolean {
  const ratios = frames
    .map((f) => f.sharpnessRatio)
    .filter((v): v is number => v !== undefined && Number.isFinite(v));
  if (ratios.length === 0) return false;
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  return (
    mean < LIVE_THRESHOLDS.sharpnessRatioLow ||
    mean > LIVE_THRESHOLDS.sharpnessRatioHigh
  );
}

function hasBlinkAsymmetry(frames: readonly LiveFrameSample[]): boolean {
  return frames.some(
    (f) =>
      f.faceDetected &&
      f.earLeft !== undefined &&
      f.earRight !== undefined &&
      Math.min(f.earLeft, f.earRight) <= LIVE_THRESHOLDS.earBlinkMax &&
      Math.abs(f.earLeft - f.earRight) >= LIVE_THRESHOLDS.earAsymmetryMax,
  );
}

/**
 * Evaluates live_look, live_turn, and live_hand measurements using thresholds from engine.
 * Includes passive sharpness mismatch, landmark jitter, and blink asymmetry signals.
 * Marked "sample" until thresholds are fitted on recorded team sessions.
 */
export function evaluateLiveMeasurements(
  measurements: LiveSessionMeasurements,
): TestResult[] {
  const baselineFrames = measurements.lookFrames.slice(0, LIVE_THRESHOLDS.baselineFrames);
  const baselineDetected = baselineFrames.filter((f) => f.faceDetected);
  const baselineScore = averageScore(baselineDetected);
  const lookJitter = computeLandmarkJitter(baselineDetected);
  const lookSharpnessMismatch = hasSharpnessMismatch(baselineDetected);

  let lookResult: TestResult;
  if (baselineDetected.length < Math.ceil(LIVE_THRESHOLDS.baselineFrames / 2)) {
    lookResult = {
      id: "live_look",
      source: "sample",
      status: "done",
      probability: null,
      sign: "not_useful",
      finding: "Sample: Could not keep a steady face baseline in frame.",
      ms: 2000,
    };
  } else {
    const strongLookSignal =
      (baselineScore !== null && baselineScore >= 0.8) ||
      (lookJitter >= LIVE_THRESHOLDS.jitterStrongRatio && lookSharpnessMismatch);
    const weakLookSignal =
      (baselineScore !== null && baselineScore >= 0.5) ||
      lookJitter >= LIVE_THRESHOLDS.jitterWeakRatio ||
      lookSharpnessMismatch;

    const prob = strongLookSignal
      ? Math.max(baselineScore ?? 0, 0.82)
      : weakLookSignal
        ? Math.max(baselineScore ?? 0, 0.65)
        : baselineScore;

    lookResult = {
      id: "live_look",
      source: "sample",
      status: "done",
      probability: prob,
      sign: strongLookSignal ? "strong_fake" : weakLookSignal ? "weak_fake" : "none",
      finding: lookSharpnessMismatch
        ? "Sample: Inner face sharpness differed from the background during baseline check."
        : "Sample: Baseline face check recorded while facing the camera.",
      ms: 2000,
    };
  }

  const maxTurn = measurements.turnFrames.reduce(
    (m, f) => Math.max(m, Math.abs(f.yawDegrees)),
    0,
  );
  let turnResult: TestResult;
  if (measurements.turnTimedOut || maxTurn < LIVE_THRESHOLDS.minTurnDegrees) {
    turnResult = {
      id: "live_turn",
      source: "sample",
      status: "done",
      probability: null,
      sign: "not_useful",
      finding: "Sample: Head turn was not completed within the time limit.",
      ms: LIVE_THRESHOLDS.promptTimeoutSeconds * 1000,
    };
  } else {
    const turnScore = averageScore(measurements.turnFrames);
    const jumps = countJumps(measurements.turnFrames);
    const lostFrames = measurements.turnFrames.filter((f) => !f.faceDetected).length;
    const scoreShift =
      baselineScore !== null && turnScore !== null
        ? Math.abs(turnScore - baselineScore)
        : 0;
    const turnJitter = computeLandmarkJitter(measurements.turnFrames);
    const blinkAnomaly = hasBlinkAsymmetry(measurements.turnFrames);
    const turnSharpnessMismatch = hasSharpnessMismatch(measurements.turnFrames);

    const strongAnomaly =
      jumps >= 2 ||
      lostFrames >= 3 ||
      scoreShift >= LIVE_THRESHOLDS.scoreShiftStrongFake ||
      turnJitter >= LIVE_THRESHOLDS.jitterStrongRatio ||
      (blinkAnomaly && turnSharpnessMismatch);
    const weakAnomaly =
      jumps >= 1 ||
      lostFrames >= 1 ||
      scoreShift >= LIVE_THRESHOLDS.scoreShiftWeakFake ||
      turnJitter >= LIVE_THRESHOLDS.jitterWeakRatio ||
      blinkAnomaly ||
      turnSharpnessMismatch;

    turnResult = {
      id: "live_turn",
      source: "sample",
      status: "done",
      probability: strongAnomaly ? 0.85 : weakAnomaly ? 0.65 : 0.15,
      sign: strongAnomaly ? "strong_fake" : weakAnomaly ? "weak_fake" : "none",
      finding: strongAnomaly
        ? "Sample: Face tracking broke or shifted sharply during the head turn."
        : weakAnomaly
          ? "Sample: Minor face tracking, blink, or sharpness shift appeared during the head turn."
          : "Sample: Face tracking stayed steady during the head turn.",
      ms: 4000,
    };
  }

  let handResult: TestResult;
  if (measurements.handTimedOut) {
    handResult = {
      id: "live_hand",
      source: "sample",
      status: "done",
      probability: null,
      sign: "not_useful",
      finding: "Sample: Hand-across-face step was not completed within the time limit.",
      ms: LIVE_THRESHOLDS.promptTimeoutSeconds * 1000,
    };
  } else {
    const occludedFrames = measurements.handFrames.filter((f) => !f.faceDetected).length;
    const handScore = averageScore(measurements.handFrames);
    const scoreShift =
      baselineScore !== null && handScore !== null
        ? Math.abs(handScore - baselineScore)
        : 0;

    const noOcclusionBreak =
      occludedFrames < LIVE_THRESHOLDS.occlusionMinFaceDropFrames &&
      scoreShift >= LIVE_THRESHOLDS.scoreShiftStrongFake;

    handResult = {
      id: "live_hand",
      source: "sample",
      status: "done",
      probability: noOcclusionBreak ? 0.88 : 0.15,
      sign: noOcclusionBreak ? "strong_fake" : "none",
      finding: noOcclusionBreak
        ? "Sample: Face pattern reacted abnormally when the hand passed across."
        : "Sample: Face behaved normally when covered by the hand.",
      ms: 4000,
    };
  }

  return [lookResult, turnResult, handResult];
}
