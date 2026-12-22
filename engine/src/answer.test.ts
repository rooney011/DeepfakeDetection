import type { TestResult } from "@dfd/contract";
import { describe, expect, it } from "vitest";
import { type DecideInput, decide } from "./answer";
import { notUseful, result } from "./testing";

const photoInput = (results: TestResult[], extra: Partial<DecideInput> = {}): DecideInput => ({
  kind: "photo",
  results,
  refused: [],
  notReached: [],
  hasFace: false,
  consent: false,
  timedOut: false,
  ...extra,
});

const clearPhoto = () => [result("quality", null), result("photo", 0.05), result("origin", null)];

describe("likely_manipulated", () => {
  it("needs 0.90 or more and a second test: a held stability test counts for a photo", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.96), result("stability", 0.93)]));
    expect(d.answer).toBe("likely_manipulated");
    expect(d.cause).toBe("confirmed");
  });

  it("is not given on one test alone, however high", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.99)]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("no_second_test");
  });

  it("is not given when the stability test broke", () => {
    const d = decide(photoInput([result("photo", 0.85), result("stability", 0.3)]));
    expect(d.answer).toBe("inconclusive");
  });

  it("is not given below 0.90, even when a second test agrees", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.89), result("stability", 0.85)]));
    expect(d.likelihood).toBeLessThan(0.9);
    expect(d.answer).toBe("inconclusive");
  });

  it("is given at just above 0.90", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.901), result("stability", 0.85)]));
    expect(d.answer).toBe("likely_manipulated");
  });

  it("can be confirmed by two different tests in a video", () => {
    const d = decide({ ...photoInput([result("voice", 0.97), result("face_swap", 0.7)]), kind: "video", consent: true, hasFace: true });
    expect(d.answer).toBe("likely_manipulated");
  });
});

describe("no_sign_found", () => {
  it("needs every test that applies to have run, and 0.10 or less", () => {
    const d = decide(photoInput(clearPhoto()));
    expect(d.answer).toBe("no_sign_found");
    expect(d.cause).toBe("all_clear");
  });

  it("is not given just above 0.10", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.11), result("origin", null)]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("mixed");
  });

  it("is not given when a face is present and the server was refused", () => {
    const d = decide(photoInput(clearPhoto(), { hasFace: true, consent: false, refused: ["face_swap"] }));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("needs_consent");
  });

  it("is not given when a face is present and the server was refused, even if no face test was offered", () => {
    const d = decide(photoInput(clearPhoto(), { hasFace: true, consent: false }));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("needs_consent");
  });

  it("is given for a face when the user agreed and the face test ran", () => {
    const d = decide(photoInput([...clearPhoto(), result("face_swap", 0.05)], { hasFace: true, consent: true }));
    expect(d.answer).toBe("no_sign_found");
  });

  it("is not given when a test failed", () => {
    const d = decide(photoInput([...clearPhoto().slice(0, 2), result("origin", null, { status: "failed", sign: "not_useful" })]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("tests_failed");
  });

  it("is not given when time ran out", () => {
    const d = decide(photoInput(clearPhoto(), { timedOut: true }));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("out_of_time");
  });

  it("is not given when a test that applies was not reached", () => {
    const d = decide(photoInput(clearPhoto(), { notReached: ["origin"] }));
    expect(d.answer).toBe("inconclusive");
  });

  it("is not given when no test produced evidence", () => {
    const d = decide(photoInput([result("quality", null)]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("nothing_ran");
  });
});

describe("inconclusive", () => {
  it("asks for the original when the photo is too small or blurred", () => {
    const d = decide(photoInput([notUseful("quality")]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("poor_quality");
  });

  it("treats a person not following live instructions as a warning, not proof", () => {
    const d = decide({ ...photoInput([result("live_look", 0.1), notUseful("live_turn"), result("live_hand", 0.1)]), kind: "live" });
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("instructions_not_followed");
  });

  it("does not blame the person when a live step failed or timed out", () => {
    const failed = result("live_turn", null, { status: "failed", sign: "not_useful" });
    const d = decide({ ...photoInput([result("live_look", 0.1), failed]), kind: "live" });
    expect(d.cause).toBe("tests_failed");
  });

  it("is the answer for a middling likelihood", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.5), result("origin", null)]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("mixed");
  });

  it("is the best a voice note can get on its own today, because voice has no second test yet", () => {
    const d = decide({ ...photoInput([result("voice", 0.99)]), kind: "voice", consent: true });
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("no_second_test");
  });
});
