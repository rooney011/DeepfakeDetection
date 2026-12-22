import { describe, expect, it } from "vitest";
import type { Answer } from "./index";

describe("engine workspace", () => {
  it("resolves contract types", () => {
    const answer: Answer = "inconclusive";
    expect(answer).toBe("inconclusive");
  });
});
