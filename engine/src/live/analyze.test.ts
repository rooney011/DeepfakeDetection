import { describe, expect, it } from "vitest";
import { LIVE } from "../thresholds";
import { type Box, type Frame, analyzeHand, analyzeLook, analyzeTurn, glitchProbability, glitches } from "./analyze";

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
    expect(analyzeLook(frames(10, () => ({ face: null }))).sign).toBe("not_useful");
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
});
