import { describe, expect, it } from "vitest";
import { type Box, type Frame, analyzeHand, analyzeTurn, glitchProbability } from "./analyze";
import { type LabelledSession, auc, fitLiveLimits, fitLogistic, stepRate } from "./fit";

const box = (x = 100, y = 100, w = 200): Box => ({ x, y, w, h: w });

/** Facing the camera, steady. */
const look = (): Frame[] => Array.from({ length: 12 }, (_, i) => ({ t: i * 100, face: box(100 + i), yaw: 0, handOverFace: false }));

/** A head turn to 45 degrees and back over 40 frames, with the face lost in `lost` separate frames: rate lost / 40. */
const turn = (lost: number, turns = true): Frame[] =>
  Array.from({ length: 40 }, (_, i) => ({
    t: i * 100,
    face: i % 3 === 2 && Math.floor(i / 3) < lost ? null : box(100 + i),
    yaw: Math.sin((i / 39) * Math.PI) * (turns ? 45 : 20),
    handOverFace: false,
  }));

/**
 * A hand over frames 10 to 19 of 30. A real face is simply hidden under the hand. A swapped face stays drawn,
 * and `displaced` separate frames jump away and back: 2 jumps each, over a 12-frame window.
 */
const hand = (displaced: number, swapped: boolean): Frame[] =>
  Array.from({ length: 30 }, (_, i) => {
    const covered = i >= 10 && i <= 19;
    const jumpy = covered && i % 2 === 0 && (i - 10) / 2 < displaced;
    return {
      t: i * 100,
      face: covered && !swapped ? null : box(jumpy ? 300 : 100),
      yaw: 0,
      handOverFace: covered,
    };
  });

const realSession = (lost: number, name?: string): LabelledSession => ({
  label: "real",
  name,
  frames: { live_look: look(), live_turn: turn(lost), live_hand: hand(0, false) },
});

const swappedSession = (lost: number, displaced: number): LabelledSession => ({
  label: "swapped",
  frames: { live_look: look(), live_turn: turn(lost), live_hand: hand(displaced, true) },
});

const reals = [0, 1, 0, 2, 1, 0].map((lost) => realSession(lost));
const swaps = [
  [6, 2],
  [9, 3],
  [12, 1],
  [8, 4],
  [14, 2],
  [10, 5],
].map(([lost, displaced]) => swappedSession(lost ?? 0, displaced ?? 0));

/** Small fixed random numbers, so the tests never change. */
const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe("step rates", () => {
  it("match what the live analysis uses", () => {
    for (const session of [...reals, ...swaps]) {
      const turnFrames = session.frames.live_turn ?? [];
      const handFrames = session.frames.live_hand ?? [];
      expect(glitchProbability(stepRate("live_turn", turnFrames) ?? Number.NaN)).toBeCloseTo(analyzeTurn(turnFrames).probability ?? Number.NaN, 12);
      expect(glitchProbability(stepRate("live_hand", handFrames) ?? Number.NaN)).toBeCloseTo(analyzeHand(handFrames).probability ?? Number.NaN, 12);
    }
  });

  it("are what the synthetic sessions were built to give", () => {
    expect(stepRate("live_turn", turn(6))).toBeCloseTo(6 / 40, 12);
    expect(stepRate("live_hand", hand(0, false))).toBe(0);
    expect(stepRate("live_hand", hand(3, true))).toBeCloseTo(6 / 12, 12);
  });

  it("are missing when the move was not finished", () => {
    expect(stepRate("live_turn", turn(0, false))).toBeNull();
    expect(stepRate("live_hand", look())).toBeNull();
    expect(stepRate("live_look", [])).toBeNull();
  });

  it("are missing for a hand seen in one frame only, or a face that never came back after the hand", () => {
    const oneHandFrame = [...look(), { t: 1200, face: box(112), yaw: 0, handOverFace: true }, ...look().map((f) => ({ ...f, t: f.t + 1300 }))];
    expect(stepRate("live_hand", oneHandFrame)).toBeNull();
    const neverBack = hand(0, false).map((f, i) => (i > 19 ? { ...f, face: null, yaw: null } : f));
    expect(stepRate("live_hand", neverBack)).toBeNull();
    // The same move with the face back is counted.
    expect(stepRate("live_hand", hand(0, false))).toBe(0);
  });

  it("do not count frames from before the face first appeared", () => {
    const lateStart = [...Array.from({ length: 5 }, (_, i) => ({ t: i * 100, face: null, yaw: null, handOverFace: false })), ...look()];
    expect(stepRate("live_look", lateStart)).toBe(0);
  });

  it("measure the head turn from where the head rested in the look move", () => {
    const held = Array.from({ length: 40 }, (_, i) => ({ t: i * 100, face: box(100 + i), yaw: 32, handOverFace: false }));
    expect(stepRate("live_turn", held)).toBe(0); // from the camera's axis, a head held at 32 degrees seems to have turned
    expect(stepRate("live_turn", held, 32)).toBeNull();

    const lookAt32 = look().map((f) => ({ ...f, yaw: 32 }));
    const stillHead: LabelledSession = { label: "real", name: "still.json", frames: { live_look: lookAt32, live_turn: held } };
    const fit = fitLiveLimits([...reals, stillHead, ...swaps]);
    expect(fit.perStep.live_turn.n_real).toBe(6);
    expect(fit.warnings.some((w) => w.includes("still.json"))).toBe(true);
  });
});

describe("auc", () => {
  it("is 1 when every swapped rate is higher, 0.5 for a tie, 0 when reversed", () => {
    expect(auc([0, 0.1], [0.2, 0.3])).toBe(1);
    expect(auc([0.1, 0.1], [0.1, 0.1])).toBe(0.5);
    expect(auc([0.2, 0.3], [0, 0.1])).toBe(0);
  });
});

describe("fitLogistic", () => {
  it("recovers a known slope and 50% point from many noisy points", () => {
    const next = random(7);
    const x: number[] = [];
    const y: (0 | 1)[] = [];
    for (let i = 0; i < 4000; i++) {
      const rate = next() * 0.5;
      x.push(rate);
      y.push(next() < 1 / (1 + Math.exp(-20 * (rate - 0.15))) ? 1 : 0);
    }
    const fit = fitLogistic(x, y, 0);
    expect(fit.slope).toBeGreaterThan(17);
    expect(fit.slope).toBeLessThan(23);
    expect(fit.atHalf).toBeGreaterThan(0.13);
    expect(fit.atHalf).toBeLessThan(0.17);
  });

  it("stays finite when the labels do not overlap", () => {
    const fit = fitLogistic([0, 0.01, 0.02, 0.3, 0.4, 0.5], [0, 0, 0, 1, 1, 1]);
    expect(Number.isFinite(fit.slope)).toBe(true);
    expect(fit.atHalf).toBeGreaterThan(0.02);
    expect(fit.atHalf).toBeLessThan(0.3);
  });

  it("refuses when every rate is the same", () => {
    expect(() => fitLogistic([0, 0, 0, 0], [0, 0, 1, 1])).toThrow(/same/);
  });
});

describe("fitLiveLimits", () => {
  it("fits limits that put every real session below 50% and every swapped one above", () => {
    const fit = fitLiveLimits([...reals, ...swaps]);
    expect(fit.n_real).toBe(6);
    expect(fit.n_swapped).toBe(6);
    expect(fit.points).toBe(24); // turn and hand for each of 12 sessions
    expect(fit.steps).toEqual(["live_turn", "live_hand"]);
    expect(fit.auc).toBeGreaterThan(0.99);
    expect(fit.glitchSlope).toBeGreaterThan(0);

    const p = (rate: number) => 1 / (1 + Math.exp(-fit.glitchSlope * (rate - fit.glitchAtHalf)));
    for (const s of reals) {
      expect(p(stepRate("live_turn", s.frames.live_turn ?? []) ?? 1)).toBeLessThan(0.5);
      expect(p(stepRate("live_hand", s.frames.live_hand ?? []) ?? 1)).toBeLessThan(0.5);
    }
    for (const s of swaps) {
      expect(p(stepRate("live_turn", s.frames.live_turn ?? []) ?? 0)).toBeGreaterThan(0.5);
      expect(p(stepRate("live_hand", s.frames.live_hand ?? []) ?? 0)).toBeGreaterThan(0.5);
    }
  });

  it("reports each move on its own, facing the camera included but not pooled", () => {
    const fit = fitLiveLimits([...reals, ...swaps]);
    expect(fit.perStep.live_turn.auc).toBe(1);
    expect(fit.perStep.live_hand.auc).toBe(1);
    expect(fit.perStep.live_turn.n_real).toBe(6);
    expect(fit.perStep.live_turn.glitchSlope).toBeGreaterThan(0);
    expect(fit.perStep.live_turn.meanRateSwapped).toBeGreaterThan(fit.perStep.live_turn.meanRateReal ?? 1);
    // Steady while facing the camera in every session: nothing to fit there.
    expect(fit.perStep.live_look.n_real).toBe(6);
    expect(fit.perStep.live_look.glitchSlope).toBeNull();
  });

  it("says plainly when there are few sessions and they do not overlap", () => {
    const fit = fitLiveLimits([...reals, ...swaps]);
    expect(fit.warnings.some((w) => w.startsWith("Few sessions"))).toBe(true);
    expect(fit.warnings.some((w) => w.includes("do not overlap"))).toBe(true);
    expect(fit.warnings.some((w) => w.startsWith("Weak separation"))).toBe(false);
  });

  it("warns about weak separation when real and swapped glitch alike", () => {
    const next = random(3);
    const noisy = (label: "real" | "swapped"): LabelledSession => ({
      label,
      frames: { live_turn: turn(Math.floor(next() * 10)), live_hand: hand(Math.floor(next() * 4), true) },
    });
    const sessions = Array.from({ length: 24 }, (_, i) => noisy(i % 2 === 0 ? "real" : "swapped"));
    const fit = fitLiveLimits(sessions);
    expect(fit.auc).toBeLessThan(0.8);
    expect(fit.warnings.some((w) => w.startsWith("Weak separation") || w.startsWith("Swapped sessions do not glitch more"))).toBe(true);
  });

  it("refuses with fewer than 3 sessions of either label", () => {
    expect(() => fitLiveLimits([...reals.slice(0, 2), ...swaps])).toThrow(/at least 3 real and 3 swapped/);
    expect(() => fitLiveLimits([...reals, ...swaps.slice(0, 2)])).toThrow(/at least 3 real and 3 swapped/);
    expect(() => fitLiveLimits([])).toThrow(/at least 3/);
  });

  it("does not count a session whose moves were never finished", () => {
    const unfinished: LabelledSession = { label: "real", name: "no-moves.json", frames: { live_look: look(), live_turn: turn(0, false) } };
    expect(() => fitLiveLimits([...reals.slice(0, 2), unfinished, ...swaps])).toThrow(/Got 2 real and 6 swapped; 1 session/);

    const fit = fitLiveLimits([...reals, unfinished, ...swaps]);
    expect(fit.n_real).toBe(6);
    expect(fit.warnings.some((w) => w.includes("no-moves.json"))).toBe(true);
  });

  it("refuses a label other than real or swapped", () => {
    const odd = { label: "fake", frames: {} } as unknown as LabelledSession;
    expect(() => fitLiveLimits([...reals, ...swaps, odd])).toThrow(/use "real" or "swapped"/);
  });
});
