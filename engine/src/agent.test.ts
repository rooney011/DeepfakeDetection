import type { TestId, TestResult } from "@dfd/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AgentInput, runAgent } from "./agent";
import { notUseful, result } from "./testing";
import { badResultFinding, failedFinding, timeoutFinding } from "./words";

/** A clock the runners move forward, so time is under the test's control. */
function makeClock() {
  let t = 0;
  return { now: () => t, advance: (ms: number) => void (t += ms) };
}
type Clock = ReturnType<typeof makeClock>;

const runner = (r: TestResult, clock?: Clock, ms = 0) =>
  vi.fn(async () => {
    clock?.advance(ms);
    return r;
  });

const input = (extra: Partial<AgentInput>): AgentInput => ({
  kind: "photo",
  consent: false,
  hasFace: false,
  sha256: "abc123",
  runners: {},
  id: "test-report",
  createdAt: "2026-12-22T12:00:00.000Z",
  now: makeClock().now,
  ...extra,
});

const testsRun = (steps: { test: TestId; result: TestResult }[]) =>
  steps.filter((s) => s.result.status !== "skipped").map((s) => s.test);

afterEach(() => {
  vi.useRealTimers();
});

describe("agent on a photo", () => {
  it("catches an AI-made photo, confirms it with the stability test, then stops", async () => {
    const faceSwap = runner(result("face_swap", 0.5));
    const report = await runAgent(
      input({
        consent: true,
        hasFace: true,
        runners: {
          quality: runner(result("quality", null)),
          photo: runner(result("photo", 0.96)),
          origin: runner(result("origin", null)),
          stability: runner(result("stability", 0.93)),
          face_swap: faceSwap,
        },
      }),
    );
    expect(report.answer).toBe("likely_manipulated");
    expect(report.manipulation).toBe("ai_made_image");
    expect(testsRun(report.steps)).toEqual(["quality", "photo", "stability"]);
    expect(faceSwap).not.toHaveBeenCalled();
    expect(report.steps[1]?.likelihoodAfter).toBeCloseTo(0.96, 10);
  });

  it("gives no_sign_found for a clear photo and does not run the stability test", async () => {
    const stability = runner(result("stability", 0.1));
    const report = await runAgent(
      input({
        runners: {
          quality: runner(result("quality", null)),
          photo: runner(result("photo", 0.05)),
          origin: runner(result("origin", null)),
          stability,
        },
      }),
    );
    expect(report.answer).toBe("no_sign_found");
    expect(testsRun(report.steps)).toEqual(["quality", "photo", "origin"]);
    expect(stability).not.toHaveBeenCalled();
  });

  it("always runs the quality check first, and stops if the photo is too small or blurred", async () => {
    const photo = runner(result("photo", 0.99));
    const report = await runAgent(input({ runners: { photo, quality: runner(notUseful("quality")) } }));
    expect(testsRun(report.steps)).toEqual(["quality"]);
    expect(photo).not.toHaveBeenCalled();
    expect(report.answer).toBe("inconclusive");
    expect(report.nextStep).toMatch(/original/);
  });

  it("skips tests that have no runner yet, without blocking the answer", async () => {
    const report = await runAgent(
      input({ runners: { quality: runner(result("quality", null)), photo: runner(result("photo", 0.04)) } }),
    );
    expect(testsRun(report.steps)).toEqual(["quality", "photo"]);
    expect(report.answer).toBe("no_sign_found");
  });
});

describe("agent and consent", () => {
  it("never sends a face to the server without consent, and says so in the report", async () => {
    const faceSwap = runner(result("face_swap", 0.05));
    const report = await runAgent(
      input({
        hasFace: true,
        consent: false,
        runners: {
          quality: runner(result("quality", null)),
          photo: runner(result("photo", 0.05)),
          origin: runner(result("origin", null)),
          face_swap: faceSwap,
        },
      }),
    );
    expect(faceSwap).not.toHaveBeenCalled();
    const skipped = report.steps.find((s) => s.test === "face_swap");
    expect(skipped?.result.status).toBe("skipped");
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toMatch(/permission/);
  });

  it("runs the face test when the user agreed", async () => {
    const faceSwap = runner(result("face_swap", 0.05));
    const report = await runAgent(
      input({
        hasFace: true,
        consent: true,
        runners: {
          quality: runner(result("quality", null)),
          photo: runner(result("photo", 0.05)),
          origin: runner(result("origin", null)),
          face_swap: faceSwap,
        },
      }),
    );
    expect(faceSwap).toHaveBeenCalledOnce();
    expect(report.answer).toBe("no_sign_found");
  });

  it("never sends a voice note to the server without consent", async () => {
    const voice = runner(result("voice", 0.99));
    const report = await runAgent(input({ kind: "voice", consent: false, runners: { voice } }));
    expect(voice).not.toHaveBeenCalled();
    expect(report.steps.map((s) => s.result.status)).toEqual(["skipped"]);
    expect(report.answer).toBe("inconclusive");
  });
});

describe("agent when things go wrong", () => {
  it("records a test that throws as failed and carries on", async () => {
    const origin = runner(result("origin", null));
    const report = await runAgent(
      input({
        runners: {
          quality: runner(result("quality", null)),
          photo: vi.fn(async () => {
            throw new Error("model did not load");
          }),
          origin,
        },
      }),
    );
    const photo = report.steps.find((s) => s.test === "photo");
    expect(photo?.result.status).toBe("failed");
    expect(photo?.result.finding).toBe(failedFinding);
    expect(origin).toHaveBeenCalledOnce();
    expect(report.answer).toBe("inconclusive");
  });

  it("refuses a result with an impossible probability", async () => {
    const report = await runAgent(
      input({ runners: { quality: runner(result("quality", null)), photo: runner(result("photo", 1.5)) } }),
    );
    const photo = report.steps.find((s) => s.test === "photo");
    expect(photo?.result.status).toBe("failed");
    expect(photo?.result.finding).toBe(badResultFinding);
  });

  it("gives a live check 60 seconds before it stops picking tests", async () => {
    const clock = makeClock();
    const hand = runner(result("live_hand", 0.1), clock, 27_000);
    const report = await runAgent(
      input({
        kind: "live",
        now: clock.now,
        runners: {
          live_look: runner(result("live_look", 0.1), clock, 27_000),
          live_turn: runner(result("live_turn", 0.1), clock, 27_000),
          live_hand: hand,
        },
      }),
    );
    expect(testsRun(report.steps)).toEqual(["live_look", "live_turn"]);
    expect(hand).not.toHaveBeenCalled();
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toMatch(/ran out of time/);
  });

  it("stops a test that never answers", async () => {
    vi.useFakeTimers();
    const pending = runAgent(
      input({
        now: undefined,
        runners: {
          quality: runner(result("quality", null)),
          photo: () => new Promise<TestResult>(() => {}),
        },
      }),
    );
    await vi.advanceTimersByTimeAsync(30_000);
    const report = await pending;
    const photo = report.steps.find((s) => s.test === "photo");
    expect(photo?.result.status).toBe("failed");
    expect(photo?.result.finding).toBe(timeoutFinding);
    expect(report.answer).toBe("inconclusive");
  });
});

describe("agent on other kinds of check", () => {
  it("runs the live moves in order: look, head turn, then hand", async () => {
    const report = await runAgent(
      input({
        kind: "live",
        runners: {
          live_hand: runner(result("live_hand", 0.3)),
          live_turn: runner(result("live_turn", 0.3)),
          live_look: runner(result("live_look", 0.3)),
        },
      }),
    );
    expect(testsRun(report.steps)).toEqual(["live_look", "live_turn", "live_hand"]);
  });

  it("catches a fake voice in a video even when the face looks fine", async () => {
    const report = await runAgent(
      input({
        kind: "video",
        consent: true,
        hasFace: true,
        runners: {
          quality: runner(result("quality", null)),
          origin: runner(result("origin", null)),
          face_swap: runner(result("face_swap", 0.05)),
          voice: runner(result("voice", 0.97)),
        },
      }),
    );
    expect(report.likelihood).toBeCloseTo(0.97, 10);
    expect(report.answer).not.toBe("no_sign_found");
  });

  it("refuses caller checks, which never merge with the fake check", async () => {
    await expect(runAgent(input({ kind: "caller" as never }))).rejects.toThrow(/checkCaller/);
  });
});

describe("agent report", () => {
  it("explains every step and keeps the file's hash", async () => {
    const report = await runAgent(
      input({
        hasFace: true,
        runners: {
          quality: runner(result("quality", null)),
          photo: runner(result("photo", 0.4)),
          origin: runner(result("origin", null)),
        },
      }),
    );
    expect(report.sha256).toBe("abc123");
    expect(report.id).toBe("test-report");
    for (const step of report.steps) {
      expect(step.why.length).toBeGreaterThan(10);
      expect(step.likelihoodAfter).toBeGreaterThanOrEqual(0);
      expect(step.likelihoodAfter).toBeLessThanOrEqual(1);
    }
    expect(report.reason.length).toBeGreaterThan(10);
    expect(report.nextStep.length).toBeGreaterThan(10);
  });
});
