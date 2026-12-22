// Every limit the engine uses lives in this file (CLAUDE.md section 5).
// Numbers marked "starting guess" must be fitted on our own recordings before we quote any result.

import type { Kind, TestId } from "@dfd/contract";

/** Answer rules from CLAUDE.md section 5. Ask the team before changing any of these. */
export const ANSWER = {
  /** likely_manipulated needs at least this likelihood... */
  likelyManipulatedMin: 0.9,
  /** ...and at least this many tests showing a fake sign. A photo's stability test holding counts as one. */
  agreeingTestsNeeded: 2,
  /** no_sign_found needs every test that applies to have run, and at most this likelihood. */
  noSignMax: 0.1,
} as const;

/** Every check starts at even odds. */
export const START_LIKELIHOOD = 0.5;

/** The agent stops picking tests after this long. */
export const TIME_BUDGET_MS = 30_000;
/** A live check gets longer: each move waits up to 10 seconds and asks once more. */
export const LIVE_TIME_BUDGET_MS = 60_000;

/** Stability test: if the photo score was above firstAbove and the second score is below secondBelow, ignore the photo sign. */
export const STABILITY = { firstAbove: 0.8, secondBelow: 0.6 } as const;

/** How a test turns its calibrated probability into a sign. Starting guess. */
export const SIGN = { strongAt: 0.9, weakAt: 0.6 } as const;

/** Keeps log-odds finite when a test reports exactly 0 or 1. */
export const PROBABILITY_FLOOR = 0.001;

/** Caller rules (CLAUDE.md section 5). Banks in India must make service calls from numbers starting with this. */
export const CALLER = { bankPrefix: "1600" } as const;

/**
 * Tests are combined within a channel. Channels are scored separately and the highest one wins,
 * so a real face cannot hide a fake voice in a video (CLAUDE.md section 4, video check).
 */
export type Channel = "visual" | "audio";

export interface TestSpec {
  /** Kinds of check this test applies to. */
  kinds: readonly Kind[];
  /** Server tests need the user's consent (CLAUDE.md rule 7). */
  where: "phone" | "server";
  channel: Channel;
  /** Applies only when the media has a face. */
  needsFace: boolean;
  /** Runs before anything else. If it says not_useful, the check stops. */
  gate: boolean;
  /** Tests that must run first, when they apply to this kind of check. */
  requires: readonly TestId[];
  /** How much this test can move the answer, used only to pick the next test. Starting guess. */
  strength: number;
  /** Multiplies the test's log-odds. 0 means it adds no evidence of its own. */
  weight: number;
  /** Expected time to run, in seconds. */
  seconds: number;
}

/** The order here breaks ties when two tests are equally useful. */
export const TESTS: Readonly<Record<TestId, TestSpec>> = {
  quality: {
    kinds: ["photo", "video"], where: "phone", channel: "visual", needsFace: false, gate: true,
    requires: [], strength: 0, weight: 0, seconds: 0.2,
  },
  photo: {
    // Calibrated on 22 December, so its probability counts in full.
    kinds: ["photo"], where: "phone", channel: "visual", needsFace: false, gate: false,
    requires: ["quality"], strength: 1, weight: 1, seconds: 2,
  },
  stability: {
    // Only confirms or cancels the photo sign. Never separate evidence.
    kinds: ["photo"], where: "phone", channel: "visual", needsFace: false, gate: false,
    requires: ["photo"], strength: 0.6, weight: 0, seconds: 2,
  },
  origin: {
    // A valid AI-made label is strong. Missing data has no probability and changes nothing.
    // Most files carry no label, so it rarely moves the answer: low strength, so it runs after the photo test.
    kinds: ["photo", "video"], where: "phone", channel: "visual", needsFace: false, gate: false,
    requires: ["quality"], strength: 0.1, weight: 1, seconds: 0.1,
  },
  live_look: {
    kinds: ["live"], where: "phone", channel: "visual", needsFace: false, gate: false,
    requires: [], strength: 0.5, weight: 0.5, seconds: 3,
  },
  live_turn: {
    kinds: ["live"], where: "phone", channel: "visual", needsFace: false, gate: false,
    requires: ["live_look"], strength: 0.9, weight: 1, seconds: 8,
  },
  live_hand: {
    kinds: ["live"], where: "phone", channel: "visual", needsFace: false, gate: false,
    requires: ["live_look"], strength: 0.9, weight: 1, seconds: 8,
  },
  face_swap: {
    // Not tuned yet (CLAUDE.md section 8): half weight, and the server caps it at weak_fake.
    kinds: ["photo", "video"], where: "server", channel: "visual", needsFace: true, gate: false,
    requires: ["quality"], strength: 0.3, weight: 0.5, seconds: 3,
  },
  voice: {
    kinds: ["voice", "video"], where: "server", channel: "audio", needsFace: false, gate: false,
    requires: [], strength: 0.8, weight: 1, seconds: 8,
  },
};

/** Quality check. Below minShortSide pixels, or sharpness below minSharpness, the photo test is not useful. Sharpness is a starting guess. */
export const QUALITY = { minShortSide: 200, minSharpness: 10 } as const;

/**
 * Live check (BUILD.md section 6). All starting guesses until fitted on our own recorded sessions,
 * so live results stay marked "sample" until then.
 */
export const LIVE = {
  /** Results are samples until the limits below are fitted on our recordings. */
  fitted: false,
  lookFrames: 10,
  /** Seconds to wait for a move before asking once more, then giving up. */
  waitSeconds: 10,
  /** The head turn must pass this many degrees. */
  turnDegrees: 30,
  /** Between two frames, a face box that moves more than this share of its width, or changes size by more, is a jump. */
  jumpShare: 0.25,
  /** Glitch rate (lost or jumping frames per frame) that maps to 50%, and how steeply it rises. */
  glitchAtHalf: 0.15,
  glitchSlope: 20,
} as const;
