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

  it("treats the other person leaving a live check as a warning, before a refused move", () => {
    const failed = result("live_turn", null, { status: "failed", sign: "not_useful" });
    const live = { ...photoInput([result("live_look", 0.1), failed]), kind: "live" as const, stopped: true };
    expect(decide({ ...live, personLeft: true })).toMatchObject({ answer: "inconclusive", cause: "person_left" });
    expect(decide({ ...live, personLeft: false }).cause).toBe("tests_failed");
    const refusedThenLeft = { ...photoInput([result("live_look", 0.1), notUseful("live_turn")]), kind: "live" as const };
    expect(decide({ ...refusedThenLeft, personLeft: true }).cause).toBe("person_left");
    // Leaving never hides strong signs: those still give Likely manipulated.
    expect(decide({ ...photoInput([result("live_look", 0.99), result("live_turn", 0.99)]), kind: "live", personLeft: true }).answer).toBe(
      "likely_manipulated",
    );
    // Only a live check has another person in it.
    expect(decide({ ...photoInput([result("quality", null), failed]), personLeft: true }).cause).not.toBe("person_left");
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

  it("is what a voice note gets for a weak or middling voice sign", () => {
    const d = decide({ ...photoInput([result("voice", 0.7)]), kind: "voice", consent: true });
    expect(d.answer).toBe("inconclusive");
  });
});

describe("the face test (a face needs it before no_sign_found)", () => {
  it("is not given when the user agreed but the face test did not run", () => {
    const d = decide(photoInput(clearPhoto(), { hasFace: true, consent: true }));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("tests_failed");
  });

  it("is not given when the face test failed or was skipped", () => {
    const failed = result("face_swap", null, { status: "failed", sign: "not_useful" });
    const skipped = result("face_swap", null, { status: "skipped", sign: "not_useful" });
    expect(decide(photoInput([...clearPhoto(), failed], { hasFace: true, consent: true })).answer).toBe("inconclusive");
    expect(decide(photoInput([...clearPhoto(), skipped], { hasFace: true, consent: false })).cause).toBe("needs_consent");
  });

  it("does not ask for the face test in a voice note or a live call", () => {
    expect(decide({ ...photoInput([result("voice", 0.03)]), kind: "voice", hasFace: true, consent: true }).answer).toBe(
      "no_sign_found",
    );
    const live = [result("live_look", 0.05), result("live_turn", 0.05), result("live_hand", 0.05)];
    expect(decide({ ...photoInput(live), kind: "live", hasFace: true, consent: false }).answer).toBe("no_sign_found");
  });
});

describe("video: picture and sound each start at 50%", () => {
  it("does not clear a video on its sound alone when nothing scored the frames", () => {
    const results = [result("quality", null), result("origin", null), result("voice", 0.03)];
    const d = decide({ ...photoInput(results), kind: "video", consent: true, hasFace: false });
    expect(d.answer).toBe("inconclusive");
    expect(d.likelihood).toBe(0.5);
  });

  it("still lets a fake voice win over frames with no evidence", () => {
    const d = decide({ ...photoInput([result("quality", null), result("voice", 0.97)]), kind: "video", consent: true });
    expect(d.likelihood).toBeCloseTo(0.97, 10);
  });
});

describe("reasons that match what happened", () => {
  it("says no clear sign, not that nothing ran, when the stability test cancelled the photo sign", () => {
    const results = [
      result("quality", null),
      result("photo", 0.95),
      result("stability", 0.4, { sign: "not_useful" }),
      result("origin", null),
    ];
    const d = decide(photoInput(results));
    expect(d.answer).toBe("inconclusive");
    expect(d.likelihood).toBe(0.5);
    expect(d.cause).toBe("mixed");
  });

  it("does not blame the photo when the quality check itself failed", () => {
    const d = decide(photoInput([result("quality", null, { status: "failed", sign: "not_useful" })]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("tests_failed");
  });

  it("says tests could not finish when the check was stopped, not that time ran out", () => {
    const d = decide({ ...photoInput([result("live_look", 0.1)], { notReached: ["live_turn", "live_hand"], stopped: true }), kind: "live" });
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("tests_failed");
  });

  it("never gives no_sign_found for a stopped check", () => {
    const live = [result("live_look", 0.05), result("live_turn", 0.05), result("live_hand", 0.05)];
    expect(decide({ ...photoInput(live, { stopped: true }), kind: "live" }).answer).toBe("inconclusive");
  });
});

describe("limits are inclusive, exactly as written", () => {
  it("gives likely_manipulated at exactly 0.90 with a second test", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.9), result("stability", 0.9)]));
    expect(d.answer).toBe("likely_manipulated");
  });

  it("gives no_sign_found at exactly 0.10 when every test ran", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.1), result("origin", null)]));
    expect(d.answer).toBe("no_sign_found");
  });

  it("stays inconclusive at 0.899 and 0.101", () => {
    expect(decide(photoInput([result("quality", null), result("photo", 0.899), result("stability", 0.9)])).answer).toBe(
      "inconclusive",
    );
    expect(decide(photoInput([result("quality", null), result("photo", 0.101), result("origin", null)])).answer).toBe(
      "inconclusive",
    );
  });
});

describe("a strong voice sign needs no second test (team decision, 23 Dec)", () => {
  const voice = (probability: number, extra: Partial<TestResult> = {}): TestResult => ({ ...result("voice", probability), ...extra });

  it("gives likely_manipulated for a voice note at 0.90 or more, and says no second test confirmed it", () => {
    const d = decide({ ...photoInput([voice(0.95)]), kind: "voice", consent: true });
    expect(d.answer).toBe("likely_manipulated");
    expect(d.cause).toBe("one_strong_test");
  });

  it("does not for a voice sign below 0.90", () => {
    const d = decide({ ...photoInput([voice(0.89)]), kind: "voice", consent: true });
    expect(d.answer).toBe("inconclusive");
  });

  it("does not when the voice test failed or was skipped", () => {
    const d = decide({ ...photoInput([voice(0.95, { status: "failed" })]), kind: "voice", consent: true });
    expect(d.answer).not.toBe("likely_manipulated");
  });

  it("catches a video whose voice is strong even when the face test found nothing", () => {
    const d = decide({ ...photoInput([voice(0.95), result("face_swap", 0.3)]), kind: "video", consent: true, hasFace: true });
    expect(d.answer).toBe("likely_manipulated");
    expect(d.cause).toBe("one_strong_test");
  });

  it("leaves photos alone: a strong photo sign still needs the stability test", () => {
    const d = decide(photoInput([result("quality", null), result("photo", 0.99)]));
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("no_second_test");
  });

  it("leaves the live check alone: one strong move is not enough", () => {
    const d = decide({ ...photoInput([result("live_look", null), result("live_hand", 0.97)]), kind: "live" });
    expect(d.answer).not.toBe("likely_manipulated");
  });
});

describe("the voice test in a live check (decided 23 Dec)", () => {
  const live = (results: TestResult[], extra: Partial<DecideInput> = {}): DecideInput =>
    photoInput(results, { kind: "live", hasFace: true, consent: true, ...extra });
  const moves = (p: number) => [result("live_look", p), result("live_turn", p), result("live_hand", p)];

  it("a voice note alone at 0.95 is still likely_manipulated", () => {
    const d = decide({ ...photoInput([result("voice", 0.95)]), kind: "voice", consent: true });
    expect(d.answer).toBe("likely_manipulated");
    expect(d.cause).toBe("one_strong_test");
  });

  it("a live check with only a strong voice sign is not: the voice needs a second test to agree", () => {
    const d = decide(live([...moves(0.05), result("voice", 0.95)]));
    expect(d.likelihood).toBeGreaterThanOrEqual(0.9); // the sound channel is the higher one
    expect(d.answer).toBe("inconclusive");
    expect(d.cause).toBe("no_second_test");
  });

  it("a live check is likely_manipulated when a move agrees with the strong voice sign", () => {
    const d = decide(live([result("live_look", 0.5), result("live_turn", 0.95), result("live_hand", 0.3), result("voice", 0.95)]));
    expect(d.answer).toBe("likely_manipulated");
    expect(d.cause).toBe("confirmed");
  });

  it("without the checker's tick, the skipped voice step does not change the answer", () => {
    const skipped = result("voice", null, { status: "skipped", sign: "not_useful" });
    const d = decide(live([...moves(0.05), skipped], { consent: false, refused: ["voice"] }));
    expect(d.answer).toBe("no_sign_found");
  });

  it("a voice test that ran and failed, or heard nothing useful, blocks no_sign_found", () => {
    const failedVoice = result("voice", null, { status: "failed", sign: "not_useful" });
    expect(decide(live([...moves(0.05), failedVoice])).answer).toBe("inconclusive");
    expect(decide(live([...moves(0.05), notUseful("voice")])).answer).toBe("inconclusive");
    expect(decide(live([...moves(0.05), result("voice", 0.05)])).answer).toBe("no_sign_found");
  });
});
