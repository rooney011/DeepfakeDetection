// Helpers for the engine's own tests. Not exported from the package.

import type { TestId, TestResult } from "@dfd/contract";
import { signFor } from "./evidence";

/** A finished test result. The sign follows the probability unless given. */
export function result(id: TestId, probability: number | null, extra: Partial<TestResult> = {}): TestResult {
  return {
    id,
    source: "sample",
    status: "done",
    probability,
    sign: probability === null ? "none" : signFor(probability),
    finding: `Test result for ${id}.`,
    ms: 10,
    ...extra,
  };
}

export const notUseful = (id: TestId): TestResult => result(id, null, { sign: "not_useful" });

/** Words that must never reach a user (CLAUDE.md rules 2 and 10). */
export const FORBIDDEN = /\b(genuine|spam|is real|looks real|are real|authentic)\b/i;
