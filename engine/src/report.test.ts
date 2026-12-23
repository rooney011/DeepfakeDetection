import type { Report, TestId } from "@dfd/contract";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Cause } from "./answer";
import { ANSWER_LABELS, isSample, manipulationOf, sha256Hex } from "./report";
import { FORBIDDEN, result } from "./testing";
import { TESTS } from "./thresholds";
import { type CheckKind, callerWords, nextStepText, reasonText, whyText } from "./words";

describe("sha256Hex", () => {
  it("matches the standard test values", async () => {
    const abc = new TextEncoder().encode("abc");
    expect(await sha256Hex(abc)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(await sha256Hex(new Uint8Array())).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("hashes a file the same way as its bytes", async () => {
    const blob = new Blob([new TextEncoder().encode("abc")]);
    expect(await sha256Hex(blob)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("manipulationOf", () => {
  it("names the manipulation from the strongest fake sign", () => {
    expect(manipulationOf("photo", [result("photo", 0.96), result("stability", 0.9)])).toBe("ai_made_image");
    expect(manipulationOf("video", [result("voice", 0.97), result("face_swap", 0.7)])).toBe("ai_voice");
    expect(manipulationOf("live", [result("live_look", 0.6), result("live_hand", 0.95)])).toBe("face_swap");
    expect(manipulationOf("photo", [result("photo", 0.05)])).toBeNull();
  });
});

describe("answer labels", () => {
  it("uses the words in CLAUDE.md section 3, exactly", () => {
    expect(ANSWER_LABELS).toEqual({
      likely_manipulated: "Likely manipulated",
      no_sign_found: "No sign of manipulation found",
      inconclusive: "Inconclusive",
    });
  });
});

describe("isSample", () => {
  const step = (source: "real" | "sample") => ({
    test: "photo" as const,
    why: "The photo test is the most useful test now, and it runs on this phone.",
    result: result("photo", 0.2, { source }),
    likelihoodAfter: 0.2,
  });

  it("is true when any step's result is a sample", () => {
    expect(isSample({ steps: [step("real"), step("sample")] })).toBe(true);
  });

  it("is false when every result came from a real model, or there are no steps", () => {
    expect(isSample({ steps: [step("real"), step("real")] })).toBe(false);
    expect(isSample({ steps: [] })).toBe(false);
  });
});

describe("every sentence the engine can write", () => {
  const kinds: CheckKind[] = ["photo", "voice", "video", "live"];
  const causes: Cause[] = [
    "confirmed", "one_strong_test", "signed_label", "all_clear", "poor_quality", "person_left", "instructions_not_followed", "needs_consent",
    "no_second_test", "tests_failed", "out_of_time", "nothing_ran", "mixed",
  ];
  const manipulations: Report["manipulation"][] = ["ai_made_image", "face_swap", "ai_voice", null];

  const sentences: string[] = [];
  for (const kind of kinds) {
    for (const cause of causes) {
      sentences.push(nextStepText(cause, kind));
      for (const m of manipulations) sentences.push(reasonText(cause, kind, m));
    }
    for (const test of Object.keys(TESTS) as TestId[]) sentences.push(whyText(test, kind));
  }
  sentences.push(...Object.values(callerWords).flatMap((w) => (typeof w === "string" ? [w] : Object.values(w))));
  sentences.push(...Object.values(ANSWER_LABELS));

  it("is short and not empty", () => {
    for (const s of sentences) {
      expect(s.length).toBeGreaterThan(10);
      expect(s.length).toBeLessThan(200);
    }
  });

  it("never says something is real or genuine, and never says spam", () => {
    for (const s of sentences) expect(s).not.toMatch(FORBIDDEN);
  });
});

describe("browser only", () => {
  it("uses no Node modules outside tests, so it runs in the browser with no network", () => {
    const dir = new URL("./", import.meta.url);
    const sources = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    expect(sources.length).toBeGreaterThan(5);
    for (const file of sources) {
      expect(readFileSync(new URL(file, dir), "utf8"), file).not.toMatch(/from "node:|require\(/);
    }
  });
});
