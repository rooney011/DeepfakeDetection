import type { TestId } from "@deepfake/contract";

export type Language = "en" | "te" | "hi";

export interface TestPolicyConfig {
  /** Relative signal strength used in usefulness = p * (1 - p) * strength / (seconds + 0.5). */
  strength: number;
  /** Weight applied to logit(probability) when combining evidence. */
  weight: number;
  /** Expected runtime in seconds for usefulness prioritization. */
  typicalSeconds: number;
  /** Whether the test runs on the server and requires user consent. */
  requiresConsent: boolean;
}

export const PRIOR_LIKELIHOOD = 0.5;
export const MAX_AGENT_SECONDS = 30;

export const ANSWER_THRESHOLDS = {
  likelyManipulatedMin: 0.9,
  noSignFoundMax: 0.1,
  agreeingFakeMinProbability: 0.6,
} as const;

export const PHOTO_PREPROCESS = {
  sameFormatMinSide: 256,
  sameFormatJpegQuality: 0.92,
  prepMinSide: 440,
  cropSize: 384,
  mean: [0.48145466, 0.4578275, 0.40821073] as const,
  std: [0.26862954, 0.26130258, 0.27577711] as const,
} as const;

export const STABILITY_THRESHOLDS = {
  /** Run stability whenever the initial photo score is above this value. */
  triggerAbove: 0.5,
  /** Crop 4% off each side, resize to 90%, save as JPEG 0.85. */
  cropFraction: 0.04,
  resizeFactor: 0.9,
  jpegQuality: 0.85,
  /** If photo > 0.8 and stability < 0.6, the sign does not hold (report not_useful). */
  highScoreMin: 0.8,
  dropBelow: 0.6,
} as const;

export const QUALITY_THRESHOLDS = {
  minShortestSidePx: 200,
  /** Minimum Laplacian variance before marking photo as very blurred. */
  minLaplacianVariance: 35,
  /** Maximum JPEG 8x8 block boundary ratio before warning about heavy compression. */
  maxBlockinessRatio: 2.2,
} as const;

export const LIVE_THRESHOLDS = {
  baselineFrames: 10,
  minTurnDegrees: 30,
  promptTimeoutSeconds: 10,
  maxRetries: 1,
  /** Placeholder thresholds until fitted on recorded team sessions (marked sample). */
  faceJumpMaxRatio: 0.22,
  scoreShiftStrongFake: 0.25,
  scoreShiftWeakFake: 0.12,
  occlusionMinFaceDropFrames: 2,
  earBlinkMax: 0.18,
  earAsymmetryMax: 0.12,
  mouthOpenMinRatio: 0.35,
  jitterStrongRatio: 0.045,
  jitterWeakRatio: 0.025,
  sharpnessRatioLow: 0.45,
  sharpnessRatioHigh: 2.4,
} as const;

export const ORIGIN_THRESHOLDS = {
  aiGeneratedProbability: 0.95,
} as const;

export const TEST_POLICIES: Record<TestId, TestPolicyConfig> = {
  quality: {
    strength: 2.0,
    weight: 0,
    typicalSeconds: 0.02,
    requiresConsent: false,
  },
  photo: {
    strength: 0.9,
    weight: 1.0,
    typicalSeconds: 0.4,
    requiresConsent: false,
  },
  stability: {
    strength: 0.85,
    weight: 0, // Stability only confirms or cancels the photo sign; never adds its own evidence.
    typicalSeconds: 0.35,
    requiresConsent: false,
  },
  origin: {
    strength: 0.7,
    weight: 1.0,
    typicalSeconds: 0.05,
    requiresConsent: false,
  },
  live_look: {
    strength: 0.6,
    weight: 0.35,
    typicalSeconds: 2.0,
    requiresConsent: false,
  },
  live_turn: {
    strength: 0.85,
    weight: 0.9,
    typicalSeconds: 4.0,
    requiresConsent: false,
  },
  live_hand: {
    strength: 0.9,
    weight: 1.0,
    typicalSeconds: 4.0,
    requiresConsent: false,
  },
  face_swap: {
    strength: 0.55,
    weight: 0.5,
    typicalSeconds: 1.5,
    requiresConsent: true,
  },
  voice: {
    strength: 0.85,
    weight: 1.0,
    typicalSeconds: 3.0,
    requiresConsent: true,
  },
};
