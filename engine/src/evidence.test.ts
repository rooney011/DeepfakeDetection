import { describe, expect, it } from "vitest";
import {
  agreeingTests,
  channelsFor,
  combinedLikelihood,
  logit,
  sigmoid,
  signFor,
  stabilityStatus,
} from "./evidence";
import { notUseful, result } from "./testing";

describe("log-odds", () => {
  it("sigmoid undoes logit", () => {
    for (const p of [0.02, 0.3, 0.5, 0.77, 0.98]) expect(sigmoid(logit(p))).toBeCloseTo(p, 10);
  });

  it("stays finite at exactly 0 and 1", () => {
    expect(Number.isFinite(logit(0))).toBe(true);
    expect(Number.isFinite(logit(1))).toBe(true);
  });
});

describe("signFor", () => {
  it("turns a probability into a sign", () => {
    expect(signFor(0.95)).toBe("strong_fake");
    expect(signFor(0.9)).toBe("strong_fake");
    expect(signFor(0.7)).toBe("weak_fake");
    expect(signFor(0.6)).toBe("weak_fake");
    expect(signFor(0.3)).toBe("none");
  });
});

describe("combined likelihood", () => {
  it("starts at 50% with no evidence", () => {
    expect(combinedLikelihood([])).toBe(0.5);
  });

  it("uses the calibrated photo probability in full", () => {
    expect(combinedLikelihood([result("photo", 0.96)])).toBeCloseTo(0.96, 10);
  });

  it("ignores tests with no probability, such as quality and a missing origin label", () => {
    expect(combinedLikelihood([result("quality", null), result("origin", null), result("photo", 0.3)])).toBeCloseTo(0.3, 10);
  });

  it("counts a valid AI-made origin label as evidence", () => {
    expect(combinedLikelihood([result("photo", 0.5), result("origin", 0.99)])).toBeCloseTo(0.99, 10);
  });

  it("never lets the stability test add evidence of its own", () => {
    expect(combinedLikelihood([result("photo", 0.95), result("stability", 0.99)])).toBeCloseTo(0.95, 10);
  });

  it("ignores skipped, failed and not-useful results", () => {
    const results = [
      result("photo", 0.2),
      result("face_swap", 0.99, { status: "skipped" }),
      result("voice", 0.99, { status: "failed" }),
      result("origin", 0.99, { sign: "not_useful" }),
    ];
    expect(combinedLikelihood(results)).toBeCloseTo(0.2, 10);
  });

  it("gives the untuned face-swap test half weight", () => {
    expect(combinedLikelihood([result("face_swap", 0.9)])).toBeCloseTo(sigmoid(0.5 * logit(0.9)), 10);
  });

  it("scores sound separately, so a real face cannot hide a fake voice", () => {
    const video = [result("face_swap", 0.05), result("voice", 0.97)];
    expect(combinedLikelihood(video)).toBeCloseTo(0.97, 10);
  });
});

describe("stability test", () => {
  it("holds when the second score stays at 0.6 or above", () => {
    expect(stabilityStatus([result("photo", 0.95), result("stability", 0.7)])).toBe("held");
    expect(stabilityStatus([result("photo", 0.95), result("stability", 0.6)])).toBe("held");
  });

  it("breaks when the first score is above 0.8 and the second is below 0.6, and cancels the photo sign", () => {
    const results = [result("photo", 0.85), result("stability", 0.4)];
    expect(stabilityStatus(results)).toBe("broke");
    expect(combinedLikelihood(results)).toBe(0.5);
  });

  it("still reads the score when the stability result reports not_useful", () => {
    const results = [result("photo", 0.85), result("stability", 0.4, { sign: "not_useful" })];
    expect(stabilityStatus(results)).toBe("broke");
  });

  it("is not checked when the photo score is 0.8 or below", () => {
    expect(stabilityStatus([result("photo", 0.8), result("stability", 0.1)])).toBe("not_checked");
  });

  it("is not checked when it did not run", () => {
    expect(stabilityStatus([result("photo", 0.95)])).toBe("not_checked");
    expect(stabilityStatus([result("photo", 0.95), notUseful("stability")])).toBe("not_checked");
  });
});

describe("agreeing tests", () => {
  it("counts a held stability test as the second test for a photo", () => {
    expect(agreeingTests([result("photo", 0.96), result("stability", 0.93)])).toEqual(["photo", "stability"]);
  });

  it("drops the photo when its sign broke", () => {
    expect(agreeingTests([result("photo", 0.85), result("stability", 0.3)])).toEqual([]);
  });

  it("counts weak fake signs but not tests pointing away from a fake", () => {
    expect(agreeingTests([result("voice", 0.95), result("face_swap", 0.65), result("origin", 0.1)])).toEqual(["voice", "face_swap"]);
  });
});

describe("channels of each kind of check", () => {
  it("gives a video picture and sound, and every other kind one channel", () => {
    expect(channelsFor("video").sort()).toEqual(["audio", "visual"]);
    expect(channelsFor("photo")).toEqual(["visual"]);
    expect(channelsFor("live")).toEqual(["visual"]);
    expect(channelsFor("voice")).toEqual(["audio"]);
    expect(channelsFor("caller")).toEqual([]);
  });

  it("keeps a channel with no evidence at 50% when the kind is given", () => {
    expect(combinedLikelihood([result("voice", 0.03)], "video")).toBe(0.5);
    expect(combinedLikelihood([result("voice", 0.03)], "voice")).toBeCloseTo(0.03, 10);
    expect(combinedLikelihood([result("voice", 0.03)])).toBeCloseTo(0.03, 10);
  });

  it("changes nothing for a photo, a voice note or a live call", () => {
    expect(combinedLikelihood([result("photo", 0.04)], "photo")).toBeCloseTo(0.04, 10);
    expect(combinedLikelihood([result("live_turn", 0.2)], "live")).toBeCloseTo(0.2, 10);
    expect(combinedLikelihood([], "photo")).toBe(0.5);
    expect(combinedLikelihood([], "caller")).toBe(0.5);
  });

  it("still lets the higher channel win in a video", () => {
    expect(combinedLikelihood([result("face_swap", 0.05), result("voice", 0.97)], "video")).toBeCloseTo(0.97, 10);
  });
});

describe("the live check's sound is an extra (voice test in the live call, 23 Dec)", () => {
  const moves = [result("live_look", 0.05), result("live_turn", 0.05), result("live_hand", 0.05)];

  it("does not hold a live check at 50% when the voice test did not run", () => {
    expect(combinedLikelihood(moves, "live")).toBeLessThan(0.1);
  });

  it("counts the sound once the voice test gave a result: the higher channel wins", () => {
    expect(combinedLikelihood([...moves, result("voice", 0.8)], "live")).toBeCloseTo(0.8, 5);
    expect(combinedLikelihood([...moves, result("voice", 0.02)], "live")).toBeLessThan(0.1);
  });
});
