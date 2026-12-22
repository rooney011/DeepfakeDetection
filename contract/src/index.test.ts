import { describe, expect, it } from "vitest";
import type { Answer, Report } from "./index.js";
import likelyManipulated from "../samples/likely_manipulated.json" with { type: "json" };
import noSignFound from "../samples/no_sign_found.json" with { type: "json" };
import inconclusive from "../samples/inconclusive.json" with { type: "json" };

const samples: Record<Answer, Report> = {
  likely_manipulated: likelyManipulated as Report,
  no_sign_found: noSignFound as Report,
  inconclusive: inconclusive as Report,
};

describe("contract samples", () => {
  it("provides a valid sample report for every answer", () => {
    for (const [answer, report] of Object.entries(samples)) {
      expect(report.answer).toBe(answer);
      expect(report.likelihood).toBeGreaterThanOrEqual(0);
      expect(report.likelihood).toBeLessThanOrEqual(1);
      expect(report.steps.length).toBeGreaterThan(0);

      for (const step of report.steps) {
        expect(step.result.source).toBe("sample");
        expect(step.result.finding).toContain("Sample");
      }

      const combinedText = [
        report.reason,
        report.nextStep,
        ...report.steps.map((s) => s.result.finding),
      ]
        .join(" ")
        .toLowerCase();
      expect(combinedText).not.toMatch(/\b(is real|is genuine|authentic)\b/);
    }
  });
});
