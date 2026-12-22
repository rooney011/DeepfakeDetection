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
 * Note: requires face_landmarker.task under /mediapipe/models/ or CDN fallback when online.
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

  return {
    faceDetected: true,
    yawDegrees: estimateYawDegrees(landmarks),
    faceBoxAreaRatio: Math.max(0, (maxX - minX) * (maxY - minY)),
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    photoScore,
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
 * Evaluates live_look, live_turn, and live_hand measurements using thresholds from engine.
 * Marked "sample" until thresholds are fitted on recorded team sessions.
 */
export function evaluateLiveMeasurements(
  measurements: LiveSessionMeasurements,
): TestResult[] {
  const baselineFrames = measurements.lookFrames.slice(0, LIVE_THRESHOLDS.baselineFrames);
  const baselineDetected = baselineFrames.filter((f) => f.faceDetected);
  const baselineScore = averageScore(baselineDetected);

  const lookResult: TestResult =
    baselineDetected.length < Math.ceil(LIVE_THRESHOLDS.baselineFrames / 2)
      ? {
          id: "live_look",
          source: "sample",
          status: "done",
          probability: null,
          sign: "not_useful",
          finding: "Sample: Could not keep a steady face baseline in frame.",
          ms: 2000,
        }
      : {
          id: "live_look",
          source: "sample",
          status: "done",
          probability: baselineScore,
          sign:
            baselineScore !== null && baselineScore >= 0.8
              ? "strong_fake"
              : baselineScore !== null && baselineScore >= 0.5
                ? "weak_fake"
                : "none",
          finding: "Sample: Baseline face check recorded while facing the camera.",
          ms: 2000,
        };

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

    const strongAnomaly =
      jumps >= 2 || lostFrames >= 3 || scoreShift >= LIVE_THRESHOLDS.scoreShiftStrongFake;
    const weakAnomaly =
      jumps >= 1 || lostFrames >= 1 || scoreShift >= LIVE_THRESHOLDS.scoreShiftWeakFake;

    turnResult = {
      id: "live_turn",
      source: "sample",
      status: "done",
      probability: strongAnomaly ? 0.85 : weakAnomaly ? 0.65 : 0.15,
      sign: strongAnomaly ? "strong_fake" : weakAnomaly ? "weak_fake" : "none",
      finding: strongAnomaly
        ? "Sample: Face tracking broke or shifted sharply during the head turn."
        : weakAnomaly
          ? "Sample: Minor face tracking shift appeared during the head turn."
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

    // A real face becomes briefly occluded when a hand passes across; a face swap may keep drawing over fingers.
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
