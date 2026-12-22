import { describe, expect, it } from "vitest";
import likelyManipulated from "@deepfake/contract/samples/likely_manipulated";
import type { Report } from "@deepfake/engine";

describe("web workspace", () => {
  it("can load contract sample reports", () => {
    const report = likelyManipulated as Report;
    expect(report.answer).toBe("likely_manipulated");
  });
});
