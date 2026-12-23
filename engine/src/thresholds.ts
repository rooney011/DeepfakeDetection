// Every limit the engine uses lives in this file (CLAUDE.md section 5).
// Numbers marked "starting guess" must be fitted on our own recordings before we quote any result.

import type { Kind, TestId } from "@dfd/contract";

/** Answer rules from CLAUDE.md section 5. Ask the team before changing any of these. */
export const ANSWER = {
  /** likely_manipulated needs at least this likelihood... */
  likelyManipulatedMin: 0.9,
  /** ...and at least this many tests showing a fake sign. A photo's stability test holding counts as one. */
  agreeingTestsNeeded: 2,
  /**
   * Tests whose strong sign is enough on its own, and the kinds of check where it is, because nothing else can agree
   * with them there (team decision, 23 Dec: a voice note or a video's sound has no second test). Photos keep the
   * stability test. A live check is not listed: there the voice is one piece of evidence and still needs a second
   * test to agree (decided 23 Dec, voice test in the live call), and a live check still needs two moves.
   * The origin label is listed for photos and videos (team decision, 23 Dec): its result has a probability only when
   * the label's signature verifies, the file is unchanged since it was signed, the signer chains to a trust anchor we
   * ship, and the label says AI (checks/origin.ts). Every other label result has no probability and decides nothing.
   */
  enoughAlone: { voice: ["voice", "video"], origin: ["photo", "video"] } as Readonly<Partial<Record<TestId, readonly Kind[]>>>,
  /** no_sign_found needs every test that applies to have run, and at most this likelihood. */
  noSignMax: 0.1,
} as const;

/**
 * Rounding slack when comparing a likelihood with the answer limits. Rebuilding a likelihood from log-odds
 * turns 0.9 into 0.8999999999999999, which would miss an inclusive limit. The limits themselves do not change.
 */
export const LIMIT_TOLERANCE = 1e-9;

/** Every check starts at even odds. */
export const START_LIKELIHOOD = 0.5;

/** The agent stops picking tests after this long. */
export const TIME_BUDGET_MS = 30_000;
/** A live check gets longer: each move waits up to 10 seconds and asks once more. */
export const LIVE_TIME_BUDGET_MS = 60_000;
/**
 * Added to a live check's time when the voice test will run (the checker ticked it), so the three moves keep their
 * 60 seconds: 8 seconds of recording plus the model server. Measured 23 Dec on this laptop: the server took 6.5 to
 * 6.7 s for an 8-second clip when idle, and 10.7 s while the same laptop also ran both browsers of a live call
 * (the whole voice step about 19 s). The rest is margin.
 */
export const LIVE_VOICE_EXTRA_MS = 25_000;

/**
 * Origin label (checks/origin.ts). The probability a verified AI-made label gets: a signed statement from the maker,
 * not a model score, so it is not calibrated. High enough to reach the likely_manipulated limit on its own, and kept
 * below 1 so the report never shows 100%.
 */
export const ORIGIN = { verifiedAiProbability: 0.99 } as const;

/** Stability test: if the photo score was above firstAbove and the second score is below secondBelow, ignore the photo sign. */
export const STABILITY = { firstAbove: 0.8, secondBelow: 0.6 } as const;

/** How a test turns its calibrated probability into a sign. Starting guess. */
export const SIGN = { strongAt: 0.9, weakAt: 0.6 } as const;

/** Keeps log-odds finite when a test reports exactly 0 or 1. */
export const PROBABILITY_FLOOR = 0.001;

/** Caller rules (CLAUDE.md section 5). */
export const CALLER = {
  /** Banks in India must make service calls from numbers starting with this. */
  bankPrefix: "1600",
  /** A 1600 number has exactly this many digits once +91, 0091 or a leading 0 is removed (TRAI 1600 series). */
  bankDigits: 10,
  /**
   * The number in the Android pop-up's link (caller-link.ts) counts as a phone number only with at least
   * linkMinDigits and at most linkMaxDigits digits, not counting a leading "00". 3 lets short numbers such as 112
   * through. 15 is the most ITU-T E.164 allows.
   */
  linkMinDigits: 3,
  linkMaxDigits: 15,
  /** The longest number text in the link, spaces and brackets included. */
  linkMaxChars: 32,
} as const;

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
  /**
   * Kinds where this test is an extra: its channel counts toward the likelihood only once it gave a result, and an
   * unscored channel does not hold the check at 50%. A live check is about the face; its sound is tested only when
   * the checker allows it.
   */
  extraFor?: readonly Kind[];
  /** Runs before anything else. If it says not_useful, the check stops. */
  gate: boolean;
  /**
   * Runs right after the gate, before any other test: it is cheap, sends nothing, and can end the check on its own,
   * so it must come before anything is sent to the server (the origin label).
   */
  early?: boolean;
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
    // The file's own C2PA label (checks/origin.ts). A verified AI-made label is strong and decides alone
    // (ANSWER.enoughAlone). Missing or unconfirmed data has no probability and changes nothing.
    // Runs right after the quality check (early), before the photo test and before anything is sent to the server.
    kinds: ["photo", "video"], where: "phone", channel: "visual", needsFace: false, gate: false, early: true,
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
    // In a live check it records the other person's sound from the call (live/voice.ts), only after the look:
    // with no face on the call the check ends there, as for the moves. live_look does not apply to the other kinds.
    kinds: ["voice", "video", "live"], extraFor: ["live"], where: "server", channel: "audio", needsFace: false, gate: false,
    requires: ["live_look"], strength: 0.8, weight: 1, seconds: 8,
  },
};

/**
 * Quality check (photo/quality.ts). Below minShortSide pixels, or with edges at least blurredEdgeWidth wide,
 * the photo test is not useful. Edge widths are in pixels on the 256-pixel copy from step 2.
 *
 * Measured on 22 Dec 2026 on the 7 NASA/ESA wallpapers in /usr/share/backgrounds/cosmic (3840 x 2160) and
 * copies made from them in memory, then on 3 public sample photos. Not yet measured on phone photos.
 * - Sharp: the photos, 2 crops of each, and copies with a sharp centre and a very blurred surround: 1 to 3.
 * - Gaussian blur on the full-size photo, radius 2 or 4: 1 to 3 (under half a pixel at the 256 size), radius 8: 3 to 6.
 * - Blur of 1 px at the 256 size: 3 to 5. Twice upscaled: 3 to 4. These stay usable.
 * - Blur of 2 px: 6 to 9 (5 of 6 caught). Blur of 3 px: 8 to 12 (6 of 6). Four times upscaled: 5 to 8 (4 of 6).
 * - The smooth satellite photo (old Laplacian sharpness 2.5, wrongly "too blurred") and every copy of it have
 *   0.29 to 0.41 strong edges per row and column, so blur is not judged. All the other photos and copies had 1.45 or more.
 * - 3 public sample photos (scikit-learn china and flower, matplotlib grace_hopper portrait), same copies:
 *   sharp 1 to 3 (the flower's own soft background included), blur of 1 px 3 to 4, blur of 2 px 6 to 7 (missed),
 *   blur of 3 px 9 to 11 (caught), four times upscaled 5 to 6 (missed).
 * The limit sits far above the sharpest photos on purpose: a wrong "too blurred" blocks a real check.
 *
 * JPEG block strength on the same 7 photos as they are: 0.02 to 0.19, after a resize: under 0.03.
 * Saved again at JPEG quality 75: 0.18 to 0.47, quality 50: 0.23 to 0.77, quality 30: 0.29 to 1.13,
 * quality 15: 0.41 to 1.71, quality 5: 0.36 to 3.6 (smooth or mostly black photos stay low). Only adds a sentence.
 */
export const QUALITY = {
  minShortSide: 200,
  /** Edge width (pixels at the 256 size) at or above which the photo is too blurred. */
  blurredEdgeWidth: 8,
  /** Strong edges per row and column needed before blur is judged. Fewer means a smooth scene: never "too blurred". */
  minEdgeDensity: 1,
  /** JPEG block strength at or above which the finding says the photo was compressed a lot. */
  strongBlocks: 1,
} as const;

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
  /** The hand move ends only after this many frames in a row show the face again with no hand on it. Starting guess. */
  handClearFrames: 3,
  /** A hand covers the face when at least this share of its points lie inside the face box. Starting guess. */
  handShare: 0.3,
  /** After the turn, the head counts as back when it is within this many degrees of where it rested. Starting guess. */
  backDegrees: 10,
  /** The hand must be over the face in at least this many frames in a row for the hand move to count. Starting guess. */
  handCoverFrames: 2,
  /**
   * The face must also be hidden in at least this many frames of that pass: lost by the face tracker, or its picture
   * changed by hiddenChange or more. A hand found by mistake on a still face never hides it (team decision, 22 Dec:
   * a noisy 320 x 240 call showed a false hand 2 to 9 frames in a row). Starting guess.
   */
  hiddenFrames: 2,
  /**
   * How much the picture inside the face box must change from the face just before the hand came, as 1 minus the
   * correlation of two 12 x 12 grey thumbnails. Measured on 22 Dec on one still face: at most 0.07 on a clear video and
   * 0.20 on a very compressed one; 0.23 to 0.38 with fingers over the eyes, a hand over the mouth or a palm across
   * the face; 0.07 to 0.09 with fingers resting on one cheek, which must not count. Starting guess.
   */
  hiddenChange: 0.25,
  /**
   * The picture change counts only while the head is posed as in the face it is compared with: within this many
   * degrees, all of roll, pitch and yaw together. Beyond it the change is unknown, never hidden. Measured on 23 Dec on
   * one still face with no hand, the head rolled: 4 degrees gives 0.06 to 0.08, 6 degrees 0.14, 8 degrees 0.24 to 0.25,
   * 10 degrees 0.30 to 0.33, so a tilt alone would read as a hidden face. MediaPipe's pose followed the roll to within
   * 1.7 degrees, moved 1.8 degrees on a 320 x 240 call at JPEG quality 30 and about 3 degrees under a palm covering half
   * the face. Starting guess.
   */
  poseDegrees: 5,
  /** The resting yaw comes from the last this-many look frames whose yaws agree... Starting guess. */
  restFrames: 5,
  /** ...to within this many degrees of each other. Starting guess. */
  restSpreadDegrees: 8,
  /** A received video that shows no new frame for this long stops the move as failed. Starting guess. */
  stalledMs: 3000,
  /** Seconds of the other person's sound recorded for the voice test. The server needs 2 to 60. */
  voiceSeconds: 8,
} as const;

/**
 * The two-person video call the live check runs over (call/room.ts): the room on the model server, and the
 * connection between the two browsers.
 */
export const CALL = {
  /** How long to wait for the room to open before saying it cannot be reached. */
  roomOpenTimeoutMs: 10_000,
  /** How long the reachability check waits, when the room refused us, before saying it cannot be reached. */
  roomProbeTimeoutMs: 5_000,
  /** How long the two browsers get to connect, from the moment they start, before the call is given up. */
  connectTimeoutMs: 30_000,
  /** Longest setup message. The server drops anything longer than 64,000 characters. */
  maxSignalChars: 64_000,
  /** Longest data channel message, in characters of JSON. Small messages only. */
  maxMessageChars: 16_000,
  /** Messages kept while the data channel is still opening. Older ones are dropped beyond this. */
  maxQueuedMessages: 32,
  /** Characters in a new room code. 24 characters from 62 give about 143 bits: too many to guess. */
  roomCodeLength: 24,
} as const;

/**
 * Looking for faces in a photo on the phone (face/search.ts and face/finder.ts): the same search as
 * find_faces in server/app/models.py. levels and minTile match server/app/thresholds.py.
 */
export const FACE_SEARCH = {
  /** The photo is shrunk so its longest side is at most this many pixels before the search. Faster, same tiles. */
  maxSide: 1280,
  /** Tile grids tried in order when the whole image shows no face: 2 x 2, then 4 x 4. Tiles overlap by half. */
  levels: [2, 4] as readonly number[],
  /** Nothing smaller than this on a side is searched (MIN_FACE_TILE on the server). */
  minTile: 32,
  /**
   * Two boxes are the same face when their centres are closer than this share of the bigger box's longest side.
   * Starting guess. The server compares nose tips with the distance between the eyes, which is about 0.4 of a
   * face box; a little more here, because a face cut by a tile edge gives a smaller, shifted box.
   */
  sameFaceCentreShare: 0.5,
  /** Faces MediaPipe reports per image or tile, as on the server (num_faces=4). */
  maxFacesPerLook: 4,
  /** A photo whose long side is more than this many times its short side (screenshots, panoramas) is searched in square tiles. */
  squareFromAspect: 2,
  /** Square-tile levels for those long photos, after the whole image: 1 = squares the size of the short side. */
  longLevels: [1, 2, 4] as readonly number[],
  /**
   * The browser's levels for long photos: level 4 dropped. On a 1080 x 9600 photo it took 5.8 to 7 s on this
   * laptop's CPU and its tiny tiles found a face that was not there; without it, 1.0 to 2.4 s and no false face.
   * The server keeps level 4, because it searches the full-size photo.
   */
  browserLongLevels: [1, 2] as readonly number[],
  /**
   * A photo whose long side is more than this many times its short side (long chat screenshots) counts as
   * "may have a face" when no face is found, so it never gets "No sign" without the face-swap test.
   * Team decision, 22 Dec: the face search is less sure on such photos.
   */
  unsureAboveAspect: 3,
} as const;

/** Uploads to the model server. The server refuses more than this too (server/app/thresholds.py MAX_UPLOAD_BYTES). */
export const UPLOAD = { maxBytes: 25 * 1024 * 1024 } as const;
