import { describe, expect, it } from "vitest";
import { LIVE } from "../thresholds";
import { liveWords } from "../words";
import {
  type Box,
  FaceBefore,
  type FaceView,
  type Frame,
  analyzeHand,
  analyzeLook,
  analyzeTurn,
  faceHidden,
  glitchProbability,
  glitches,
  greyThumbnail,
  handCoversFace,
  handDone,
  handRate,
  lookDone,
  pictureChange,
  poseAngle,
  restingYaw,
  THUMB_SIDE,
  turnDone,
} from "./analyze";

const box = (x = 100, y = 100, w = 200): Box => ({ x, y, w, h: w });

/** A steady face, frame every 100 ms, with optional yaw and hand per frame. */
const frames = (n: number, make: (i: number) => Partial<Frame> = () => ({})): Frame[] =>
  Array.from({ length: n }, (_, i) => ({ t: i * 100, face: box(100 + i, 100), yaw: 0, handOverFace: false, ...make(i) }));

describe("glitches", () => {
  it("counts nothing for a steady face", () => {
    expect(glitches(frames(20))).toEqual({ frames: 20, lost: 0, jumps: 0, rate: 0 });
  });

  it("counts lost frames and jumps", () => {
    const f = frames(10, (i) => (i === 3 ? { face: null } : i === 6 ? { face: box(400, 100) } : {}));
    const g = glitches(f);
    expect(g.lost).toBe(1);
    expect(g.jumps).toBe(2); // jumping away and back
  });

  it("counts a sudden change of size as a jump", () => {
    expect(glitches(frames(3, (i) => (i === 1 ? { face: box(100, 100, 300) } : {}))).jumps).toBe(2);
  });

  it("does not count frames before the face first appears", () => {
    // The video is still starting: 5 frames with no face, then 10 steady ones.
    expect(glitches(frames(15, (i) => (i < 5 ? { face: null, yaw: null } : {})))).toEqual({ frames: 10, lost: 0, jumps: 0, rate: 0 });
  });

  it("still counts a face lost after it first appeared", () => {
    const g = glitches(frames(12, (i) => (i < 2 || i === 6 ? { face: null, yaw: null } : {})));
    expect(g).toEqual({ frames: 10, lost: 1, jumps: 0, rate: 0.1 });
  });

  it("counts nothing when no face is ever seen", () => {
    expect(glitches(frames(5, () => ({ face: null, yaw: null })))).toEqual({ frames: 0, lost: 0, jumps: 0, rate: 0 });
  });
});

describe("glitches when the call changes its video size", () => {
  // The same face, at the same place in the picture: 20% of the width, 40% in from the left, 30% down.
  const share = { x: 0.4, y: 0.3, w: 0.2, h: 0.3 };
  const sized = (w: number, h: number, dx = 0): Partial<Frame> => ({
    face: { x: (share.x + dx) * w, y: share.y * h, w: share.w * w, h: share.h * h },
    videoWidth: w,
    videoHeight: h,
  });
  const steps: [number, number][] = [
    [640, 480],
    [480, 360],
    [320, 240],
  ];
  const step = (i: number): [number, number] => steps[Math.floor(i / 3)] ?? [320, 240];

  it("does not count a still face as jumping when the video gets smaller", () => {
    const f = frames(9, (i) => sized(...step(i)));
    expect(f.map((x) => x.face?.w)).toEqual([128, 128, 128, 96, 96, 96, 64, 64, 64]);
    expect(glitches(f)).toEqual({ frames: 9, lost: 0, jumps: 0, rate: 0 });
  });

  it("still counts a face that really moves across a size change", () => {
    // Half its width to the right just as the video drops from 640 x 480 to 480 x 360, then still.
    const f = frames(6, (i) => (i < 3 ? sized(640, 480) : sized(480, 360, share.w / 2)));
    expect(glitches(f).jumps).toBe(1);
  });

  it("uses the boxes as they are when a frame has no size, as before", () => {
    const f = frames(9, (i) => {
      const { face } = sized(...step(i));
      return { face };
    });
    expect(glitches(f).jumps).toBe(2);
    // One frame with a size and the next without: also as before.
    const mixed = frames(2, (i) => (i === 0 ? sized(640, 480) : { face: sized(480, 360).face }));
    expect(glitches(mixed).jumps).toBe(1);
  });
});

describe("glitch probability", () => {
  it("is low for a steady face, 50% at the starting limit, and high for a broken one", () => {
    expect(glitchProbability(0)).toBeLessThan(0.1);
    expect(glitchProbability(LIVE.glitchAtHalf)).toBeCloseTo(0.5, 10);
    expect(glitchProbability(0.5)).toBeGreaterThan(0.99);
  });
});

describe("live_look", () => {
  it("is marked sample until the limits are fitted", () => {
    expect(analyzeLook(frames(10)).source).toBe(LIVE.fitted ? "real" : "sample");
  });

  it("finds a steady face with no sign", () => {
    const r = analyzeLook(frames(10));
    expect(r.sign).toBe("none");
    expect(r.probability).toBeLessThan(0.1);
  });

  it("is not useful when no face is seen", () => {
    const r = analyzeLook(frames(10, () => ({ face: null })));
    expect(r.sign).toBe("not_useful");
    expect(r.finding).toBe(liveWords.noFace);
  });

  it("finds no sign for a steady face whose video started late", () => {
    for (const late of [3, 5]) {
      const r = analyzeLook(frames(late + 10, (i) => (i < late ? { face: null, yaw: null } : {})));
      expect(r.sign).toBe("none");
      expect(r.probability).toBeLessThan(0.1);
    }
  });
});

describe("where the head rests", () => {
  it("is the median yaw of the frames with a face", () => {
    expect(restingYaw(frames(5, (i) => ({ yaw: [14, 15, 90, 16, 15][i] ?? 0 })))).toBe(15);
    expect(restingYaw(frames(4, (i) => ({ yaw: [10, 12, 14, 16][i] ?? 0 })))).toBe(13);
  });

  it("skips frames with no face or no yaw, and is 0 when none is left", () => {
    expect(restingYaw(frames(4, (i) => (i === 0 ? { face: null, yaw: 80 } : i === 1 ? { yaw: null } : { yaw: 20 })))).toBe(20);
    expect(restingYaw(frames(3, () => ({ face: null, yaw: null })))).toBe(0);
    expect(restingYaw([])).toBe(0);
  });

  it("comes from the frames after the person settled, not while they were still looking away", () => {
    expect([LIVE.lookFrames, LIVE.restFrames, LIVE.restSpreadDegrees]).toEqual([10, 5, 8]);
    // Still looking 15 degrees to one side when the instruction appears, then facing the camera.
    const look = frames(11, (i) => ({ yaw: i < 6 ? 15 : 0 }));
    expect(lookDone(look.slice(0, 10))).toBe(false); // 10 faces, but the last 5 yaws are 15, 0, 0, 0, 0
    expect(lookDone(look)).toBe(true); // 5 frames in a row read 0
    expect(restingYaw(look)).toBe(0);
    expect(restingYaw(look.slice(0, 10))).toBe(15); // before: the median of all
  });

  it("keeps a camera that is off to one side", () => {
    const look = frames(10, (i) => ({ yaw: 12 + (i % 3) - 1 }));
    expect(lookDone(look)).toBe(true);
    expect(restingYaw(look)).toBe(12);
  });

  it("takes the last steady stretch when the head moved again later", () => {
    // Steady at 0, then the head drifts off: the rest is still 0, and the look is not done while it moves.
    const look = frames(12, (i) => ({ yaw: i < 7 ? 0 : (i - 6) * 10 }));
    expect(restingYaw(look)).toBe(0);
    expect(lookDone(look)).toBe(false);
  });

  it("lets the look end on enough faces alone when the tracker gives no yaw", () => {
    expect(lookDone(frames(9, () => ({ yaw: null })))).toBe(false);
    expect(lookDone(frames(10, () => ({ yaw: null })))).toBe(true);
  });
});

describe("live_turn", () => {
  const turning = (i: number) => ({ yaw: Math.sin((i / 19) * Math.PI) * 45 });

  it("is not useful when the head never passes 30 degrees", () => {
    const r = analyzeTurn(frames(20, (i) => ({ yaw: i })));
    expect(r.sign).toBe("not_useful");
    expect(r.probability).toBeNull();
  });

  it("finds no sign when the face holds together through the turn", () => {
    expect(analyzeTurn(frames(20, turning)).sign).toBe("none");
  });

  it("finds a fake sign when the face breaks up during the turn", () => {
    const r = analyzeTurn(frames(20, (i) => ({ ...turning(i), face: i % 3 === 0 ? null : box(100 + (i % 2) * 150, 100) })));
    expect(r.sign).toBe("strong_fake");
  });

  it("measures the turn from where the head rests, with the camera off to one side", () => {
    // Rests at 15 degrees, turns to 45 and comes back to 15.
    const offAxis = frames(8, (i) => ({ yaw: [15, 25, 35, 45, 35, 25, 15, 15][i] ?? 15 }));
    expect(turnDone(offAxis, 15)).toBe(true);
    expect(analyzeTurn(offAxis, 15).sign).toBe("none");
    // Measured from the camera's axis, the person would be asked to repeat a turn they made.
    expect(turnDone(offAxis)).toBe(false);
  });

  it("is not useful when a head held off to one side never turns", () => {
    const held = frames(200, () => ({ yaw: 32 }));
    const r = analyzeTurn(held, 32);
    expect(r.sign).toBe("not_useful");
    expect(r.finding).toBe(liveWords.didNotTurn);
    expect(turnDone(held, 32)).toBe(false);
  });

  it("does not count a frame with no face as turned, whatever the rest", () => {
    const lost = frames(5, (i) => (i < 4 ? { face: null, yaw: null } : { yaw: 32 }));
    expect(analyzeTurn(lost, 32).sign).toBe("not_useful");
    expect(turnDone(lost, 32)).toBe(false);
  });
});

describe("live_hand", () => {
  const hand = (i: number) => i >= 8 && i <= 12;

  it("is not useful when no hand passes across the face", () => {
    expect(analyzeHand(frames(20)).sign).toBe("not_useful");
  });

  it("does not count a real face that simply vanishes behind the hand", () => {
    const r = analyzeHand(frames(20, (i) => ({ handOverFace: hand(i), face: hand(i) ? null : box(100 + i, 100) })));
    expect(r.sign).toBe("none");
  });

  it("finds a fake sign when the face jumps around the hand", () => {
    const r = analyzeHand(frames(20, (i) => ({ handOverFace: hand(i), face: hand(i) ? box(100 + (i % 2) * 150, 100) : box(100, 100) })));
    expect(r.probability).toBeGreaterThan(0.9);
  });

  it("is not useful when no face is seen in the move, even if a hand is found where the face last was", () => {
    const r = analyzeHand(frames(10, (i) => ({ face: null, yaw: null, handOverFace: i >= 3 && i <= 6 })));
    expect(r.sign).toBe("not_useful");
    expect(r.finding).toBe(liveWords.noFace);
  });

  it("uses the same rate that fitting uses", () => {
    const f = frames(20, (i) => ({ handOverFace: hand(i), face: hand(i) ? box(100 + (i % 2) * 150, 100) : box(100, 100) }));
    expect(analyzeHand(f).probability).toBeCloseTo(glitchProbability(handRate(f) ?? Number.NaN), 12);
    expect(handRate(frames(5))).toBeNull();
  });
});

describe("a face lost under the hand", () => {
  const steady = box(100, 100);
  const jumped = box(170, 100);
  /** face, face + hand, lost, lost, jumped face + hand, face, face, face. The lost frames may or may not show the hand. */
  const move = (handWhenLost: boolean): Frame[] =>
    [
      { face: steady, handOverFace: false },
      { face: steady, handOverFace: true },
      { face: null, handOverFace: handWhenLost },
      { face: null, handOverFace: handWhenLost },
      { face: jumped, handOverFace: true },
      { face: steady, handOverFace: false },
      { face: steady, handOverFace: false },
      { face: steady, handOverFace: false },
    ].map((f, i) => ({ t: i * 100, yaw: f.face ? 0 : null, ...f }));

  it("does not end the move until the face is seen clear of the hand", () => {
    expect(LIVE.handClearFrames).toBe(3);
    const f = move(true);
    const doneAfter = f.map((_, i) => handDone(f.slice(0, i + 1)));
    expect(doneAfter).toEqual([false, false, false, false, false, false, false, true]);
  });

  it("sees the face jump as the hand leaves", () => {
    const r = analyzeHand(move(true));
    expect(r.sign).toBe("strong_fake");
    expect(r.probability).toBeGreaterThan(0.9);
  });

  it("is not done with no hand, or with the hand still on the face", () => {
    expect(handDone(frames(10))).toBe(false);
    expect(handDone(frames(10, (i) => ({ handOverFace: i >= 5 })))).toBe(false);
    expect(handDone(frames(10, (i) => (i === 5 || i === 6 ? { handOverFace: true, faceChange: 0.4 } : {})))).toBe(true);
    // The same hand over a face that stays in plain view is not a pass (team decision, 22 Dec).
    expect(handDone(frames(10, (i) => ({ handOverFace: i === 5 || i === 6 })))).toBe(false);
  });

  it("does not end the move when the hand was seen only in single frames apart", () => {
    // The tracker missed the hand while the face was lost, so the hand shows in frames 1 and 4 only.
    const f = move(false);
    expect(f.map((_, i) => handDone(f.slice(0, i + 1))).some(Boolean)).toBe(false);
    expect(analyzeHand(f).finding).toBe(liveWords.noHand);
  });
});

describe("the face must be hidden during the hand pass (team decision, 22 Dec)", () => {
  /** 10 still frames, then `middle`, then 3 clear frames. Each middle frame has a hand over the face. */
  const pass = (middle: Partial<Frame>[]): Frame[] =>
    frames(10 + middle.length + LIVE.handClearFrames, (i) => (i >= 10 && i < 10 + middle.length ? { handOverFace: true, ...middle[i - 10] } : {}));
  const noPass = (f: Frame[]) => {
    expect(f.map((_, i) => handDone(f.slice(0, i + 1))).some(Boolean)).toBe(false);
    expect(handRate(f)).toBeNull();
    expect(analyzeHand(f)).toMatchObject({ sign: "not_useful", probability: null, finding: liveWords.noHand });
  };

  it("does not count a hand found on a still face that stays in plain view", () => {
    // A noisy 320 x 240 call showed a hand that was not there for 2 to 9 frames in a row.
    noPass(pass(Array.from({ length: 9 }, () => ({ faceChange: 0.05 }))));
    noPass(pass(Array.from({ length: 9 }, () => ({}))));
  });

  it("does not count fingers resting on the cheek", () => {
    expect(LIVE.hiddenChange).toBe(0.25);
    noPass(pass(Array.from({ length: 12 }, () => ({ faceChange: 0.09 }))));
  });

  it("needs the face hidden in more than one frame", () => {
    expect(LIVE.hiddenFrames).toBe(2);
    noPass(pass([{ faceChange: 0.4 }, { faceChange: 0.05 }, { faceChange: 0.05 }]));
    const f = pass([{ faceChange: 0.4 }, { faceChange: 0.05 }, { faceChange: 0.4 }]);
    expect(handDone(f)).toBe(true);
    expect(analyzeHand(f)).toMatchObject({ sign: "none", finding: liveWords.steady });
  });

  it("counts a face the tracker keeps but whose picture is covered", () => {
    const f = pass(Array.from({ length: 4 }, () => ({ faceChange: 0.3 })));
    expect(handDone(f)).toBe(true);
    expect(analyzeHand(f).sign).toBe("none");
  });

  it("counts a face lost under the hand, even when the hand tracker misses it then", () => {
    const f = pass([{}, {}, { face: null, yaw: null, handOverFace: false }, { face: null, yaw: null, handOverFace: false }]);
    expect(handDone(f)).toBe(true);
  });

  it("still counts a swapped face that glitches over the hand, so its fake sign is kept", () => {
    const f = pass(Array.from({ length: 6 }, (_, k) => ({ face: box(k % 2 === 0 ? 400 : 110, 100) })));
    expect(handDone(f)).toBe(true);
    expect(analyzeHand(f).probability).toBeGreaterThan(0.9);
  });

  it("gives a swapped face drawn cleanly over the hand a warning, not a steady result", () => {
    noPass(pass(Array.from({ length: 6 }, () => ({ faceChange: 0.02 }))));
  });

  it("treats frames saved before this rule, with no picture change, by lost faces and jumps only", () => {
    expect(faceHidden({ t: 0, face: box(), yaw: 0, handOverFace: true })).toBe(false);
    expect(faceHidden({ t: 0, face: box(), yaw: 0, handOverFace: true, faceChange: null })).toBe(false);
    expect(faceHidden({ t: 0, face: null, yaw: null, handOverFace: true })).toBe(true);
  });
});

describe("a head that tilts or turns is not a hidden face", () => {
  /** A column-major 4 x 4 head pose turned `deg` degrees around one axis, its rotation part scaled by `k`. */
  const pose = (deg = 0, axis: "roll" | "yaw" | "pitch" = "roll", k = 1): number[] => {
    const c = Math.cos((deg * Math.PI) / 180);
    const s = Math.sin((deg * Math.PI) / 180);
    const r = { roll: [c, s, 0, -s, c, 0, 0, 0, 1], yaw: [c, 0, -s, 0, 1, 0, s, 0, c], pitch: [1, 0, 0, 0, c, s, 0, -s, c] }[axis].map((v) => v * k);
    return [...r.slice(0, 3), 0, ...r.slice(3, 6), 0, ...r.slice(6, 9), 0, 3, -2, -40, 1];
  };
  // Thumbnails in one plane: two at angle a and b apart have a picture change of exactly 1 - cos(a - b).
  const n = THUMB_SIDE * THUMB_SIDE;
  const centred = (v: number[]) => v.map((x) => x - v.reduce((sum, y) => sum + y, 0) / n);
  const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, x, i) => sum + x * (b[i] ?? 0), 0);
  const u = centred(Array.from({ length: n }, (_, i) => 40 * Math.sin(i * 0.9) + 25 * Math.cos(i / 5)));
  const w0 = centred(Array.from({ length: n }, (_, i) => 30 * Math.cos(i * 1.7 + 0.3) + 20 * Math.sin(i / 3)));
  const w1 = w0.map((x, i) => x - (dot(w0, u) / dot(u, u)) * (u[i] ?? 0));
  const w = w1.map((x) => x * Math.sqrt(dot(u, u) / dot(w1, w1)));
  const pic = (angle: number) => Float64Array.from(u, (x, i) => 120 + Math.cos(angle) * x + Math.sin(angle) * (w[i] ?? 0));
  /** The angle between two thumbnails whose picture change is `change`. */
  const apart = (change: number) => Math.acos(1 - change);

  interface Shown {
    pic: Float64Array;
    pose?: number[] | null;
    face?: boolean;
    hand?: boolean;
  }
  const upright: Shown = { pic: pic(0) };
  const times = (k: number, shown: Shown): Shown[] => Array.from({ length: k }, () => shown);
  /** The hand move as the tracker reads it: each frame's picture change comes from one FaceBefore, as in tracker.ts. */
  const run = (shown: Shown[]): Frame[] => {
    const before = new FaceBefore();
    return shown.map((s, i) => {
      const found = s.face !== false;
      const handOverFace = s.hand === true;
      const view: FaceView = { now: s.pic, pose: found ? (s.pose === undefined ? pose() : s.pose) : null, faceFound: found, handOverFace };
      return { t: i * 100, face: found ? box(100, 100) : null, yaw: found ? 0 : null, handOverFace, faceChange: before.step(view) };
    });
  };
  const noPass = (f: Frame[]) => {
    expect(f.map((_, i) => handDone(f.slice(0, i + 1))).some(Boolean)).toBe(false);
    expect(handRate(f)).toBeNull();
    expect(analyzeHand(f)).toMatchObject({ sign: "not_useful", probability: null, finding: liveWords.noHand });
  };
  const changes = (f: Frame[]) => f.map((x) => (typeof x.faceChange === "number" ? Number(x.faceChange.toFixed(3)) : x.faceChange));

  it("measures the angle between two head poses, around any axis and whatever the scale", () => {
    expect(LIVE.poseDegrees).toBe(5);
    expect(poseAngle(pose(), pose())).toBeLessThan(1e-4);
    for (const axis of ["roll", "yaw", "pitch"] as const) {
      expect(poseAngle(pose(0, axis), pose(10, axis))).toBeCloseTo(10, 2);
      expect(poseAngle(pose(10, axis), pose(0, axis))).toBeCloseTo(10, 2);
    }
    expect(poseAngle(pose(3), pose(-7))).toBeCloseTo(10, 2);
    expect(poseAngle(pose(0), pose(10, "roll", 1.7))).toBeCloseTo(10, 2);
    expect(poseAngle(pose(10, "yaw", 0.5), pose(0, "yaw", 2))).toBeCloseTo(10, 2);
    expect(poseAngle(pose(), [1, 0, 0])).toBeNaN();
    expect(poseAngle(pose(), new Array(16).fill(0))).toBeNaN();
  });

  it("makes the picture change unknown when the face is found at another pose, not hidden", () => {
    for (const axis of ["roll", "yaw", "pitch"] as const) {
      const before = new FaceBefore();
      before.step({ now: pic(0), pose: pose(), faceFound: true, handOverFace: false });
      expect(before.step({ now: pic(apart(0.4)), pose: pose(10, axis), faceFound: true, handOverFace: true })).toBeNull();
      expect(before.step({ now: pic(apart(0.4)), pose: pose(4, axis), faceFound: true, handOverFace: true })).toBeCloseTo(0.4, 9);
    }
  });

  it("does not count fingers resting on the cheek while the head tilts 10 degrees", () => {
    // Measured on one still face: fingers on the cheek 0.08 upright, 0.38 with the head tilted 10 degrees.
    const fingers: Shown = { pic: pic(apart(0.078)), hand: true };
    const tilted: Shown = { pic: pic(apart(0.38)), pose: pose(10), hand: true };
    const f = run([...times(5, upright), ...times(3, fingers), ...times(3, tilted), ...times(4, upright)]);
    expect(changes(f)).toEqual([null, 0, 0, 0, 0, 0.078, 0.078, 0.078, null, null, null, 0, 0, 0, 0]);
    noPass(f);
    // The same pictures with the head held still would be a covered face: it is the pose that makes them unknown.
    expect(handDone(run([...times(5, upright), ...times(3, fingers), ...times(3, { ...tilted, pose: pose() }), ...times(4, upright)]))).toBe(true);
  });

  it("follows a quick tilt, so a false hand on the still, tilted face is not a pass", () => {
    expect(LIVE.handClearFrames).toBe(3);
    const tilted: Shown = { pic: pic(apart(0.295)), pose: pose(10) };
    const f = run([...times(3, upright), ...times(3, tilted), ...times(2, { ...tilted, hand: true }), ...times(3, tilted)]);
    expect(changes(f)).toEqual([null, 0, 0, null, null, null, 0, 0, 0, 0, 0]);
    noPass(f);
    // A false hand that comes before the face has followed the tilt is unknown, not hidden.
    noPass(run([...times(3, upright), tilted, ...times(2, { ...tilted, hand: true }), ...times(3, tilted)]));
  });

  it("keeps the face from before when a tilt lasts only one or two frames with no hand", () => {
    for (const held of [1, 2]) {
      const before = new FaceBefore();
      const step = (v: Partial<FaceView>) => before.step({ now: pic(0), pose: pose(), faceFound: true, handOverFace: false, ...v });
      step({});
      for (let k = 0; k < held; k++) expect(step({ now: pic(apart(0.3)), pose: pose(10) })).toBeNull();
      // Still the upright face: a covered upright face is hidden, the tilted face is unknown.
      expect(step({ now: pic(apart(0.4)), handOverFace: true })).toBeCloseTo(0.4, 9);
      expect(step({ now: pic(apart(0.3)), pose: pose(10) })).toBeNull();
    }
    // A frame with a hand, or with no face, starts the count again.
    for (const pause of [{ handOverFace: true }, { faceFound: false, pose: null }]) {
      const before = new FaceBefore();
      const step = (v: Partial<FaceView>) => before.step({ now: pic(0), pose: pose(), faceFound: true, handOverFace: false, ...v });
      step({});
      const tiltedFace = { now: pic(apart(0.3)), pose: pose(10) };
      step(tiltedFace);
      step(tiltedFace);
      step({ ...tiltedFace, ...pause });
      expect(step(tiltedFace)).toBeNull();
      expect(step(tiltedFace)).toBeNull();
      expect(step({})).toBeCloseTo(0, 9); // the upright face is still the one compared with
    }
  });

  it("still counts a real hand pass on a tilted head", () => {
    const tilt = apart(0.295);
    const tilted: Shown = { pic: pic(tilt), pose: pose(10) };
    // The hand covers the face at the tilted pose; the pose wobbles 3 degrees under it (a palm moved it 3.3 when measured).
    const covered = run([...times(3, upright), ...times(4, tilted), ...times(3, { pic: pic(tilt + apart(0.4)), pose: pose(13), hand: true }), ...times(3, tilted)]);
    expect(changes(covered).slice(7, 10)).toEqual([0.4, 0.4, 0.4]);
    expect(handDone(covered)).toBe(true);
    expect(analyzeHand(covered)).toMatchObject({ sign: "none", finding: liveWords.steady });
    // The face tracker loses the face under the hand.
    const lost = run([...times(3, upright), ...times(4, tilted), ...times(3, { pic: pic(2), face: false, hand: true }), ...times(3, tilted)]);
    expect(handDone(lost)).toBe(true);
    expect(analyzeHand(lost)).toMatchObject({ sign: "none", finding: liveWords.steady });
    // Upright all along, as before.
    expect(handDone(run([...times(5, upright), ...times(3, { pic: pic(apart(0.4)), hand: true }), ...times(3, upright)]))).toBe(true);
  });

  it("does not let one changed frame at the same pose, with no hand found, replace the face", () => {
    const before = new FaceBefore();
    const step = (now: Float64Array) => before.step({ now, pose: pose(), faceFound: true, handOverFace: false });
    expect(step(pic(0))).toBeNull();
    expect(step(pic(apart(0.4)))).toBeCloseTo(0.4, 9);
    expect(step(pic(0))).toBeCloseTo(0, 9);
  });

  it("makes a face found with no pose unknown, still compares a lost face, and forgets the face when reset", () => {
    const before = new FaceBefore();
    before.step({ now: pic(0), pose: pose(), faceFound: true, handOverFace: false });
    expect(before.step({ now: pic(apart(0.4)), pose: null, faceFound: true, handOverFace: true })).toBeNull();
    expect(before.step({ now: pic(apart(0.4)), pose: null, faceFound: false, handOverFace: true })).toBeCloseTo(0.4, 9);
    expect(before.step({ now: null, pose: pose(), faceFound: true, handOverFace: true })).toBeNull();
    before.reset();
    expect(before.step({ now: pic(apart(0.4)), pose: pose(), faceFound: true, handOverFace: false })).toBeNull();
    expect(before.step({ now: pic(0), pose: pose(), faceFound: true, handOverFace: false })).toBeCloseTo(0.4, 9);
  });
});

describe("picture change", () => {
  const side = THUMB_SIDE * 4;
  /** RGBA pixels of a side x side crop, grey value per pixel from `grey(x, y)`. */
  const crop = (grey: (x: number, y: number) => number): Uint8ClampedArray => {
    const out = new Uint8ClampedArray(side * side * 4);
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const v = grey(x, y);
        out.set([v, v, v, 255], (y * side + x) * 4);
      }
    }
    return out;
  };
  const face = (x: number, y: number) => 120 + 60 * Math.sin(x / 5) * Math.cos(y / 7);

  it("averages blocks into a 12 x 12 grey thumbnail", () => {
    const t = greyThumbnail(crop(() => 100), side);
    expect(t).toHaveLength(THUMB_SIDE * THUMB_SIDE);
    expect([...t].every((v) => Math.abs(v - 100) < 1e-9)).toBe(true);
  });

  it("is 0 for the same picture, and for the same picture in darker light", () => {
    const a = greyThumbnail(crop(face), side);
    expect(pictureChange(a, a)).toBeCloseTo(0, 9);
    const darker = greyThumbnail(crop((x, y) => face(x, y) * 0.6), side);
    expect(pictureChange(a, darker)).toBeLessThan(0.01); // pixels are whole numbers, so not exactly 0
  });

  it("is high for a different picture, and 1 for a flat one such as a palm filling the box", () => {
    const a = greyThumbnail(crop(face), side);
    const other = greyThumbnail(crop((x, y) => 120 + 60 * Math.sin(y / 3 + 1)), side);
    expect(pictureChange(a, other)).toBeGreaterThan(LIVE.hiddenChange);
    expect(pictureChange(a, greyThumbnail(crop(() => 180), side))).toBe(1);
    const inverted = greyThumbnail(crop((x, y) => 240 - face(x, y)), side);
    expect(pictureChange(a, inverted)).toBe(1);
  });
});

describe("how long the hand must be over the face", () => {
  const steady = (): Partial<Frame> => ({ face: box(100, 100) });
  /** 12 frames with a face, then `middle`, then 3 clear frames. */
  const pass = (middle: Partial<Frame>[]): Frame[] =>
    [...Array.from({ length: 12 }, steady), ...middle, ...Array.from({ length: LIVE.handClearFrames }, steady)].map((f, i) => ({
      t: i * 100,
      yaw: 0,
      handOverFace: false,
      face: null,
      ...f,
    }));
  const notUseful = (f: Frame[]) => {
    expect(handDone(f)).toBe(false);
    expect(handRate(f)).toBeNull();
    const r = analyzeHand(f);
    expect(r).toMatchObject({ sign: "not_useful", probability: null, finding: liveWords.noHand });
  };

  it("does not count a hand seen in one frame only", () => {
    expect(LIVE.handCoverFrames).toBe(2);
    notUseful(pass([{ ...steady(), handOverFace: true }]));
  });

  it("does not count two hand frames that are not in a row", () => {
    notUseful(pass([{ ...steady(), handOverFace: true }, steady(), { ...steady(), handOverFace: true }]));
  });

  it("counts two hand frames in a row that hide the face", () => {
    const f = pass([
      { ...steady(), handOverFace: true, faceChange: 0.4 },
      { ...steady(), handOverFace: true, faceChange: 0.4 },
    ]);
    expect(handDone(f)).toBe(true);
    expect(handRate(f)).toBe(0);
    expect(analyzeHand(f)).toMatchObject({ sign: "none", finding: liveWords.steady });
  });

  it("compares the face where it comes back with where it was, however long it stayed lost", () => {
    // Lost under the hand for frames 10 to 19, still lost for 3 frames after the hand left, then back 250 px away:
    // more than its own width (200).
    const f: Frame[] = frames(26, (i) =>
      i < 10 ? {} : i < 20 ? { face: null, yaw: null, handOverFace: true } : i < 23 ? { face: null, yaw: null } : { face: box(350, 100) },
    );
    expect(handDone(f)).toBe(true);
    // From frame 9 (just before the hand) to frame 23 (the face back): 15 frames, one jump.
    expect(handRate(f)).toBeCloseTo(1 / 15, 12);
    expect(analyzeHand(f).probability).toBeGreaterThan(glitchProbability(0));
  });

  it("gives nothing to judge when the face never comes back after the hand", () => {
    const f: Frame[] = frames(200, (i) => (i < 10 ? {} : i < 20 ? { face: null, yaw: null, handOverFace: true } : { face: null, yaw: null }));
    expect(f.map((_, i) => handDone(f.slice(0, i + 1))).some(Boolean)).toBe(false);
    expect(handRate(f)).toBeNull();
    expect(analyzeHand(f)).toMatchObject({ sign: "not_useful", probability: null, finding: liveWords.noHand });
  });
});

describe("hand over the face", () => {
  const face: Box = { x: 0.4, y: 0.3, w: 0.2, h: 0.3 };
  /** A hand of 10 points, `inside` of them in the face box. */
  const handWith = (inside: number) => Array.from({ length: 10 }, (_, i) => (i < inside ? { x: 0.5, y: 0.45 } : { x: 0.9, y: 0.9 }));

  it("needs 30% of a hand's points inside the face box", () => {
    expect(handCoversFace([handWith(3)], face)).toBe(true);
    expect(handCoversFace([handWith(2)], face)).toBe(false);
    expect(handCoversFace([handWith(0), handWith(10)], face)).toBe(true);
  });

  it("counts a point on the edge of the box as inside", () => {
    expect(handCoversFace([[{ x: 0.4, y: 0.3 }]], face)).toBe(true);
    expect(handCoversFace([[{ x: 0.6, y: 0.6 }]], face)).toBe(true);
    expect(handCoversFace([[{ x: 0.61, y: 0.6 }]], face)).toBe(false);
  });

  it("is false with no hands, or a hand with no points", () => {
    expect(handCoversFace([], face)).toBe(false);
    expect(handCoversFace([[]], face)).toBe(false);
  });
});
