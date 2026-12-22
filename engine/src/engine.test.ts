import { describe, expect, it } from "vitest";
import type { TestId, TestResult } from "@deepfake/contract";
import {
  combineLikelihood,
  decideAnswer,
  evaluateCaller,
  runAgent,
  scoreTestUsefulness,
} from "./index";

function makeResult(
  id: TestId,
  overrides: Partial<TestResult> = {},
): TestResult {
  return {
    id,
    source: "real",
    status: "done",
    probability: null,
    sign: "none",
    finding: `Test ${id} finished.`,
    ms: 50,
    ...overrides,
  };
}

describe("evidence engine and answer rules", () => {
  it("returns likely_manipulated when likelihood >= 0.90 and stability confirms photo", async () => {
    const report = await runAgent({
      id: "r1",
      kind: "photo",
      sha256: "abc123",
      availableTests: ["quality", "photo", "stability", "origin"],
      runTest: async (test) => {
        if (test === "quality") return makeResult("quality");
        if (test === "origin") return makeResult("origin", { probability: null, sign: "none" });
        if (test === "photo") {
          return makeResult("photo", { probability: 0.94, sign: "strong_fake" });
        }
        if (test === "stability") {
          return makeResult("stability", { probability: 0.91, sign: "strong_fake" });
        }
        throw new Error(`Unexpected test ${test}`);
      },
    });

    expect(report.answer).toBe("likely_manipulated");
    expect(report.manipulation).toBe("ai_made_image");
    // Stability must NOT add extra log-odds on top of photo's 0.94.
    expect(report.likelihood).toBeCloseTo(0.94, 3);
  });

  it("cancels photo sign and returns inconclusive when stability drops below 0.6", async () => {
    const report = await runAgent({
      id: "r2",
      kind: "photo",
      sha256: "abc123",
      availableTests: ["quality", "photo", "stability", "origin"],
      runTest: async (test) => {
        if (test === "quality") return makeResult("quality");
        if (test === "origin") return makeResult("origin", { probability: null, sign: "none" });
        if (test === "photo") {
          return makeResult("photo", { probability: 0.85, sign: "strong_fake" });
        }
        if (test === "stability") {
          return makeResult("stability", { probability: 0.52, sign: "not_useful" });
        }
        throw new Error(`Unexpected test ${test}`);
      },
    });

    expect(report.answer).toBe("inconclusive");
    expect(report.manipulation).toBeNull();
    expect(report.likelihood).toBe(0.5);
  });

  it("never returns likely_manipulated when only one test flags fake", () => {
    const decision = decideAnswer({
      kind: "photo",
      allApplicableRan: true,
      steps: [
        {
          test: "photo",
          why: "Scan photo",
          result: makeResult("photo", { probability: 0.95, sign: "strong_fake" }),
          likelihoodAfter: 0.95,
        },
      ],
    });

    expect(decision.answer).toBe("inconclusive");
    expect(decision.manipulation).toBeNull();
  });

  it("returns no_sign_found when all applicable tests ran and likelihood <= 0.10", async () => {
    const report = await runAgent({
      id: "r3",
      kind: "photo",
      sha256: "abc123",
      hasFace: false,
      availableTests: ["quality", "photo", "stability", "origin"],
      runTest: async (test) => {
        if (test === "quality") return makeResult("quality");
        if (test === "origin") return makeResult("origin", { probability: null, sign: "none" });
        if (test === "photo") {
          return makeResult("photo", { probability: 0.06, sign: "none" });
        }
        throw new Error(`Unexpected test ${test}`);
      },
    });

    expect(report.answer).toBe("no_sign_found");
    expect(report.likelihood).toBeLessThanOrEqual(0.1);
    expect(report.reason.toLowerCase()).not.toContain("real");
    expect(report.reason.toLowerCase()).not.toContain("genuine");
  });

  it("blocks no_sign_found when photo has a face and server consent was refused", async () => {
    const report = await runAgent({
      id: "r4",
      kind: "photo",
      sha256: "abc123",
      hasFace: true,
      consent: false,
      availableTests: ["quality", "photo", "stability", "origin", "face_swap"],
      runTest: async (test) => {
        if (test === "face_swap") throw new Error("Must not run server test without consent");
        if (test === "quality") return makeResult("quality");
        if (test === "origin") return makeResult("origin", { probability: null, sign: "none" });
        return makeResult("photo", { probability: 0.05, sign: "none" });
      },
    });

    expect(report.answer).toBe("inconclusive");
    expect(report.steps.some((s) => s.test === "face_swap")).toBe(false);
  });

  it("stops immediately when quality check is not_useful", async () => {
    const ran: TestId[] = [];
    const report = await runAgent({
      id: "r5",
      kind: "photo",
      sha256: "abc123",
      availableTests: ["quality", "photo", "origin"],
      runTest: async (test) => {
        ran.push(test);
        return makeResult(test, { sign: "not_useful", probability: null });
      },
    });

    expect(ran).toEqual(["quality"]);
    expect(report.answer).toBe("inconclusive");
  });

  it("ignores missing origin data and counts valid AI origin label as strong fake", () => {
    const missingOrigin = combineLikelihood([
      makeResult("photo", { probability: 0.08, sign: "none" }),
      makeResult("origin", { probability: null, sign: "none" }),
    ]);
    expect(missingOrigin).toBeCloseTo(0.08, 3);

    const withAiOrigin = combineLikelihood([
      makeResult("photo", { probability: 0.7, sign: "weak_fake" }),
      makeResult("origin", { probability: 0.95, sign: "strong_fake" }),
    ]);
    expect(withAiOrigin).toBeGreaterThan(0.95);
  });

  it("stops when the 30-second budget is reached", async () => {
    let clock = 0;
    const report = await runAgent({
      id: "r6",
      kind: "live",
      sha256: null,
      availableTests: ["quality", "live_look", "live_turn", "live_hand"],
      nowMs: () => clock,
      runTest: async (test) => {
        clock += 16_000;
        return makeResult(test, { source: "sample", finding: `Sample: ${test}` });
      },
    });

    expect(report.steps.length).toBe(2);
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toContain("Sample");
  });

  it("computes usefulness using p*(1-p)*strength/(seconds+0.5)", () => {
    const sHalf = scoreTestUsefulness("photo", 0.5);
    const sExtreme = scoreTestUsefulness("photo", 0.95);
    expect(sHalf).toBeGreaterThan(sExtreme);
  });

  it("supports Telugu and Hindi report templates", async () => {
    const reportTe = await runAgent({
      id: "r-te",
      kind: "photo",
      sha256: "abc",
      language: "te",
      availableTests: ["quality", "photo", "origin"],
      runTest: async (t) =>
        makeResult(t, { probability: t === "photo" ? 0.05 : null, sign: "none" }),
    });
    expect(reportTe.reason).toMatch(/[\u0C00-\u0C7F]/);

    const reportHi = await runAgent({
      id: "r-hi",
      kind: "photo",
      sha256: "abc",
      language: "hi",
      availableTests: ["quality", "photo", "origin"],
      runTest: async (t) =>
        makeResult(t, { probability: t === "photo" ? 0.05 : null, sign: "none" }),
    });
    expect(reportHi.reason).toMatch(/[\u0900-\u097F]/);
  });
});

describe("caller rules", () => {
  it("flags likely_scam for otp, cvv_or_pin, card_number, or install_app", () => {
    for (const field of ["otp", "cvv_or_pin", "card_number", "install_app"] as const) {
      const res = evaluateCaller({
        claims: "bank",
        asked: [field],
        detailsMatch: "yes",
      });
      expect(res.answer).toBe("likely_scam");
      expect(res.nextStep).toBe("Hang up and call the number printed on your card.");
    }
  });

  it("flags likely_scam when detailsMatch is no", () => {
    const res = evaluateCaller({
      claims: "bank",
      asked: ["nothing"],
      detailsMatch: "no",
    });
    expect(res.answer).toBe("likely_scam");
  });

  it("adds a 1600 warning when claiming bank from a non-1600 number and cannot confirm", () => {
    const res = evaluateCaller({
      number: "+91 9876543210",
      claims: "bank",
      asked: ["nothing"],
      detailsMatch: "yes",
    });
    expect(res.answer).toBe("cannot_confirm");
    expect(res.reasons.some((r) => r.includes("1600"))).toBe(true);
    expect(res.reasons.some((r) => r.toLowerCase().includes("scammers"))).toBe(true);
    expect(res.nextStep).toBe("Hang up and call the number printed on your card.");
  });

  it("does not add a 1600 warning when number starts with 1600 and still returns cannot_confirm", () => {
    const res = evaluateCaller({
      number: "1600-123-456",
      claims: "bank",
      asked: ["nothing"],
      detailsMatch: "yes",
    });
    expect(res.answer).toBe("cannot_confirm");
    expect(res.reasons.some((r) => r.includes("1600"))).toBe(false);
    expect(res.reasons.join(" ").toLowerCase()).not.toContain("genuine");
  });

  it("returns cannot_confirm for money/open_link/stay_on_call alone", () => {
    const res = evaluateCaller({
      claims: "police_or_government",
      asked: ["money", "stay_on_call"],
      detailsMatch: "not_sure",
    });
    expect(res.answer).toBe("cannot_confirm");
  });
});
