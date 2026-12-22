import { describe, expect, it } from "vitest";
import { LIVE } from "../thresholds";
import { liveWords } from "../words";
import {
  type Box,
  type Frame,
  analyzeHand,
  analyzeLook,
  analyzeTurn,
  glitchProbability,
  glitches,
  handCoversFace,
  handDone,
  handRate,
  lookDone,
  restingYaw,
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
    expect(handDone(frames(10, (i) => ({ handOverFace: i === 5 || i === 6 })))).toBe(true);
  });

  it("does not end the move when the hand was seen only in single frames apart", () => {
    // The tracker missed the hand while the face was lost, so the hand shows in frames 1 and 4 only.
    const f = move(false);
    expect(f.map((_, i) => handDone(f.slice(0, i + 1))).some(Boolean)).toBe(false);
    expect(analyzeHand(f).finding).toBe(liveWords.noHand);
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

  it("counts two hand frames in a row", () => {
    const f = pass([
      { ...steady(), handOverFace: true },
      { ...steady(), handOverFace: true },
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
