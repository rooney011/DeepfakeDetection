import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Answer } from "./index";
import { sampleCallerResults, sampleReports } from "./samples";

const answers: Answer[] = ["likely_manipulated", "no_sign_found", "inconclusive"];
const readSample = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../samples/${name}`, import.meta.url), "utf8"));

// Rules 2 and 10 in CLAUDE.md: never say something is real, never call a caller genuine, never say "spam".
const forbidden = /\b(genuine|spam|is real|looks real|are real)\b/i;

describe("sample reports", () => {
  it("has one sample for each answer", () => {
    expect(Object.keys(sampleReports).sort()).toEqual([...answers].sort());
    for (const answer of answers) expect(sampleReports[answer].answer).toBe(answer);
  });

  it("marks every test result as a sample", () => {
    for (const report of Object.values(sampleReports)) {
      for (const step of report.steps) {
        expect(step.result.source).toBe("sample");
        expect(step.result.id).toBe(step.test);
      }
    }
  });

  it("keeps likelihoods and probabilities between 0 and 1", () => {
    for (const report of Object.values(sampleReports)) {
      expect(report.likelihood).toBeGreaterThanOrEqual(0);
      expect(report.likelihood).toBeLessThanOrEqual(1);
      for (const step of report.steps) {
        expect(step.likelihoodAfter).toBeGreaterThanOrEqual(0);
        expect(step.likelihoodAfter).toBeLessThanOrEqual(1);
        const p = step.result.probability;
        if (p !== null) expect(p >= 0 && p <= 1).toBe(true);
      }
    }
  });

  it("matches the JSON files", () => {
    for (const [answer, report] of Object.entries(sampleReports)) {
      expect(readSample(`report.${answer}.json`)).toEqual(report);
    }
    for (const [answer, result] of Object.entries(sampleCallerResults)) {
      expect(readSample(`caller.${answer}.json`)).toEqual(result);
    }
  });

  it("never uses forbidden words", () => {
    const text = JSON.stringify([sampleReports, sampleCallerResults]);
    expect(text).not.toMatch(forbidden);
  });
});

describe("sample caller results", () => {
  it("always tells the user to call the number on their card", () => {
    for (const result of Object.values(sampleCallerResults)) {
      expect(result.nextStep).toBe("Hang up and call the number printed on your card.");
    }
  });
});
