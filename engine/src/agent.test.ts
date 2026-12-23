import type { Step, TestId, TestResult } from "@dfd/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AgentInput, runAgent } from "./agent";
import { PlainError } from "./errors";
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
    // The origin label runs right after the quality check (TESTS.origin.early): no label, so it changes nothing.
    expect(testsRun(report.steps)).toEqual(["quality", "origin", "photo", "stability"]);
    expect(faceSwap).not.toHaveBeenCalled();
    expect(report.steps[2]?.likelihoodAfter).toBeCloseTo(0.96, 10);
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
    expect(testsRun(report.steps)).toEqual(["quality", "origin", "photo"]);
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

  it("stops a live check when no face is seen, without asking for the head turn or the hand", async () => {
    const turn = vi.fn(runner(result("live_turn", 0.3)));
    const hand = vi.fn(runner(result("live_hand", 0.3)));
    const report = await runAgent(
      input({
        kind: "live",
        runners: { live_look: runner(notUseful("live_look")), live_turn: turn, live_hand: hand },
      }),
    );
    expect(testsRun(report.steps)).toEqual(["live_look"]);
    expect(turn).not.toHaveBeenCalled();
    expect(hand).not.toHaveBeenCalled();
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toBe("The person did not follow the instructions. That is a warning, not proof.");
  });

  it("stops a live check when the first move fails", async () => {
    const turn = vi.fn(runner(result("live_turn", 0.3)));
    const report = await runAgent(
      input({
        kind: "live",
        runners: {
          live_look: async () => {
            throw new Error("camera stopped");
          },
          live_turn: turn,
          live_hand: runner(result("live_hand", 0.3)),
        },
      }),
    );
    expect(report.steps.map((s) => `${s.test}:${s.result.status}`)).toEqual(["live_look:failed", "voice:skipped"]);
    expect(turn).not.toHaveBeenCalled();
    expect(report.answer).toBe("inconclusive");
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

describe("agent and the face test", () => {
  it("does not clear a face when the user agreed but no face runner was given, and says so in the step log", async () => {
    const report = await runAgent(
      input({
        hasFace: true,
        consent: true,
        runners: { quality: runner(result("quality", null)), photo: runner(result("photo", 0.03)) },
      }),
    );
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toMatch(/could not finish/);
    const face = report.steps.find((s) => s.test === "face_swap");
    expect(face?.result.status).toBe("failed");
    expect(face?.result.finding).toBe(failedFinding);
    expect(report.steps.map((s) => s.test)).toEqual(["quality", "photo", "face_swap"]);
  });

  it("adds no face step when the check stopped early for another reason", async () => {
    const report = await runAgent(
      input({ hasFace: true, consent: true, runners: { quality: runner(notUseful("quality")) } }),
    );
    expect(report.steps.map((s) => s.test)).toEqual(["quality"]);
    expect(report.reason).toMatch(/too small or too blurred/);
  });
});

describe("agent on a video", () => {
  it("does not clear a video on a low voice score when nothing scored the frames", async () => {
    const report = await runAgent(
      input({
        kind: "video",
        consent: true,
        hasFace: false,
        runners: {
          quality: runner(result("quality", null)),
          origin: runner(result("origin", null)),
          voice: runner(result("voice", 0.03)),
        },
      }),
    );
    expect(report.answer).toBe("inconclusive");
    expect(report.likelihood).toBe(0.5);
    for (const step of report.steps) expect(step.likelihoodAfter).toBe(0.5);
  });
});

describe("agent when a test fails", () => {
  it("does not blame the photo when the quality check crashed", async () => {
    const photo = runner(result("photo", 0.03));
    const report = await runAgent(
      input({
        runners: {
          quality: vi.fn(async () => {
            throw new Error("decode error");
          }),
          photo,
        },
      }),
    );
    expect(photo).not.toHaveBeenCalled();
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toBe("Some tests could not finish, so there is not enough to go on.");
  });

  it("keeps a plain sentence from a runner as the finding, and hides any other error", async () => {
    const sentence = "The model server took too long to answer.";
    const report = await runAgent(
      input({
        kind: "voice",
        consent: true,
        runners: {
          voice: vi.fn(async () => {
            throw new PlainError(sentence);
          }),
        },
      }),
    );
    expect(report.steps[0]?.result).toMatchObject({ status: "failed", finding: sentence });
    const other = await runAgent(
      input({
        kind: "voice",
        consent: true,
        runners: {
          voice: vi.fn(async () => {
            throw new TypeError("fetch failed at 10.0.0.2");
          }),
        },
      }),
    );
    expect(other.steps[0]?.result.finding).toBe(failedFinding);
  });
});

describe("agent can be stopped", () => {
  it("aborts a test that never answers when its time is up, so the runner can stop its own work", async () => {
    vi.useFakeTimers();
    let seen: AbortSignal | undefined;
    const pending = runAgent(
      input({
        now: undefined,
        runners: {
          quality: runner(result("quality", null)),
          photo: (signal) => {
            seen = signal;
            return new Promise<TestResult>(() => {});
          },
        },
      }),
    );
    await vi.advanceTimersByTimeAsync(29_000);
    expect(seen).toBeInstanceOf(AbortSignal);
    expect(seen?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    const report = await pending;
    expect(seen?.aborted).toBe(true);
    const photo = report.steps.find((s) => s.test === "photo");
    expect(photo?.result).toMatchObject({ status: "failed", finding: timeoutFinding });
  });

  it("does not abort a test that finished in time", async () => {
    let seen: AbortSignal | undefined;
    await runAgent(
      input({
        runners: {
          quality: vi.fn(async (signal?: AbortSignal) => {
            seen = signal;
            return result("quality", null);
          }),
        },
      }),
    );
    expect(seen?.aborted).toBe(false);
  });

  it("stops the running test at once when the page stops the check, and still gives a report", async () => {
    const hangUp = new AbortController();
    let seen: AbortSignal | undefined;
    const hand = runner(result("live_hand", 0.1));
    const report = await runAgent(
      input({
        kind: "live",
        signal: hangUp.signal,
        runners: {
          live_look: runner(result("live_look", 0.1)),
          live_turn: (signal) => {
            seen = signal;
            setTimeout(() => hangUp.abort(), 5);
            return new Promise<TestResult>(() => {});
          },
          live_hand: hand,
        },
      }),
    );
    expect(seen?.aborted).toBe(true);
    expect(hand).not.toHaveBeenCalled();
    expect(report.steps.map((s) => `${s.test}:${s.result.status}`)).toEqual(["live_look:done", "live_turn:failed", "voice:skipped"]);
    expect(report.steps[1]?.result.finding).toBe(failedFinding);
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toBe("Some tests could not finish, so there is not enough to go on.");
  });

  it("keeps the stop's own sentence as the stopped test's finding when it is a PlainError", async () => {
    const left = "The other person left the call.";
    const stopWith = async (reason: unknown[]) => {
      const hangUp = new AbortController();
      return runAgent(
        input({
          kind: "live",
          signal: hangUp.signal,
          runners: {
            live_look: runner(result("live_look", 0.1)),
            live_turn: () => {
              setTimeout(() => hangUp.abort(...reason), 5);
              return new Promise<TestResult>(() => {});
            },
          },
        }),
      );
    };
    const plain = await stopWith([new PlainError(left)]);
    expect(plain.steps[1]?.result).toMatchObject({ status: "failed", finding: left });
    const cutOff = await stopWith([new PlainError("The call was cut off. Try again.")]);
    expect(cutOff.steps[1]?.result).toMatchObject({ status: "failed", finding: "The call was cut off. Try again." });
    for (const reason of [[], [new Error("call ended")], [new PlainError("  ")]]) {
      const other = await stopWith(reason);
      expect(other.steps[1]?.result).toMatchObject({ status: "failed", finding: failedFinding });
      // Any stop other than the person leaving reads as a connection problem, a cut-off call included.
      expect([other.answer, other.reason, other.nextStep]).toEqual([cutOff.answer, cutOff.reason, cutOff.nextStep]);
    }
    expect(cutOff.answer).toBe("inconclusive");
    expect(cutOff.reason).toBe("Some tests could not finish, so there is not enough to go on.");
    expect(cutOff.nextStep).toBe("Check your connection and try again.");
  });

  it("treats the other person leaving the call as a warning (team decision, 22 Dec)", async () => {
    const left = "The other person left the call.";
    const warning = "The other person left the call before the check finished. That is a warning, not proof.";
    const next = "Do not act on anything from this call until you can check with the person another way.";

    // The page stops the check with the call's reason while a move runs.
    const hangUp = new AbortController();
    const stopped = await runAgent(
      input({
        kind: "live",
        signal: hangUp.signal,
        runners: {
          live_look: runner(result("live_look", 0.1)),
          live_turn: () => {
            setTimeout(() => hangUp.abort(new PlainError(left)), 5);
            return new Promise<TestResult>(() => {});
          },
        },
      }),
    );
    expect([stopped.answer, stopped.reason, stopped.nextStep]).toEqual(["inconclusive", warning, next]);

    // A move fails with it, as the call session does once the other person has gone.
    const thrown = await runAgent(
      input({
        kind: "live",
        runners: {
          live_look: runner(result("live_look", 0.1)),
          live_turn: async () => {
            throw new PlainError(left);
          },
        },
      }),
    );
    expect(thrown.steps.map((s) => s.result.finding)).toContain(left);
    expect([thrown.answer, thrown.reason, thrown.nextStep]).toEqual(["inconclusive", warning, next]);

    // They left before the check began.
    const early = new AbortController();
    early.abort(new PlainError(left));
    const before = await runAgent(input({ kind: "live", signal: early.signal, runners: { live_look: runner(result("live_look", 0.1)) } }));
    expect(before.steps.map((s) => `${s.test}:${s.result.status}`)).toEqual(["voice:skipped"]); // the voice test, not allowed: a skipped step (it is an extra in a live check)
    expect([before.answer, before.reason]).toEqual(["inconclusive", warning]);
  });

  it("never gives the leaving warning outside a live check", async () => {
    const report = await runAgent(
      input({
        runners: {
          quality: runner(result("quality", null)),
          photo: async () => {
            throw new PlainError("The other person left the call.");
          },
        },
      }),
    );
    expect(report.reason).not.toMatch(/left the call/);
  });

  it("runs nothing when the check was stopped before it began", async () => {
    const hangUp = new AbortController();
    hangUp.abort();
    const look = runner(result("live_look", 0.1));
    const report = await runAgent(input({ kind: "live", signal: hangUp.signal, runners: { live_look: look } }));
    expect(look).not.toHaveBeenCalled();
    expect(report.steps.map((s) => `${s.test}:${s.result.status}`)).toEqual(["voice:skipped"]); // the voice test, not allowed: a skipped step (it is an extra in a live check)
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).not.toMatch(/ran out of time/);
  });

  it("ignores a stop that comes after every test has run", async () => {
    const hangUp = new AbortController();
    const report = await runAgent(
      input({
        kind: "live",
        signal: hangUp.signal,
        onStep: (step) => step.test === "live_hand" && hangUp.abort(),
        runners: {
          live_look: runner(result("live_look", 0.05)),
          live_turn: runner(result("live_turn", 0.05)),
          live_hand: runner(result("live_hand", 0.05)),
        },
      }),
    );
    expect(report.answer).toBe("no_sign_found");
  });
});

describe("agent progress", () => {
  it("reports each step as it is recorded, skipped ones included, with the likelihood after it", async () => {
    const seen: [Step, number][] = [];
    const report = await runAgent(
      input({
        hasFace: true,
        consent: false,
        onStep: (step, likelihood) => seen.push([step, likelihood]),
        runners: {
          quality: runner(result("quality", null)),
          photo: runner(result("photo", 0.3)),
          origin: runner(result("origin", null)),
          face_swap: runner(result("face_swap", 0.1)),
        },
      }),
    );
    expect(seen.map(([s]) => s)).toEqual(report.steps);
    expect(seen.map(([, p]) => p)).toEqual(report.steps.map((s) => s.likelihoodAfter));
    expect(seen.at(-1)?.[0].result.status).toBe("skipped");
  });

  it("calls the page between tests, before the next test starts", async () => {
    const order: string[] = [];
    await runAgent(
      input({
        onStep: (step) => order.push(`step ${step.test}`),
        runners: {
          quality: vi.fn(async () => (order.push("run quality"), result("quality", null))),
          photo: vi.fn(async () => (order.push("run photo"), result("photo", 0.3))),
        },
      }),
    );
    expect(order).toEqual(["run quality", "step quality", "run photo", "step photo"]);
  });

  it("never lets a broken progress callback break the check", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      const throwing = await runAgent(
        input({
          onStep: () => {
            throw new Error("screen broke");
          },
          runners: { quality: runner(result("quality", null)), photo: runner(result("photo", 0.03)) },
        }),
      );
      expect(throwing.answer).toBe("no_sign_found");
      const rejecting = await runAgent(
        input({
          onStep: (async () => {
            throw new Error("screen broke");
          }) as unknown as AgentInput["onStep"],
          runners: { quality: runner(result("quality", null)), photo: runner(result("photo", 0.03)) },
        }),
      );
      expect(rejecting.answer).toBe("no_sign_found");
      await new Promise((r) => setTimeout(r, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });
});

describe("the voice test in a live check (decided 23 Dec)", () => {
  const liveRunners = (clock: Clock) => ({
    live_look: runner(result("live_look", 0.05), clock, 3_000),
    live_turn: runner(result("live_turn", 0.05), clock, 20_000),
    live_hand: runner(result("live_hand", 0.05), clock, 20_000),
  });

  it("without the checker's tick, never calls the voice runner and skips it with the consent words", async () => {
    const clock = makeClock();
    const voice = runner(result("voice", 0.9));
    const report = await runAgent(input({ kind: "live", hasFace: true, sha256: null, now: clock.now, runners: { ...liveRunners(clock), voice } }));
    expect(voice).not.toHaveBeenCalled();
    const step = report.steps.find((s) => s.test === "voice");
    expect(step?.result.status).toBe("skipped");
    expect(step?.result.finding).toBe("Skipped. This test sends the call to our server, and you did not allow that.");
    expect(report.answer).toBe("no_sign_found"); // the live check's answer is as before
  });

  it("with the tick, runs the voice test after the look, and the whole check fits the longer time", async () => {
    const clock = makeClock();
    const voice = runner(result("voice", 0.1), clock, 19_000);
    const report = await runAgent(
      input({ kind: "live", consent: true, hasFace: true, sha256: null, now: clock.now, runners: { ...liveRunners(clock), voice } }),
    );
    expect(voice).toHaveBeenCalledTimes(1);
    // 3 + 19 + 20 + 20 = 62 s: more than a live check without the voice test gets, within its extra time
    expect(report.steps.map((s) => `${s.test}:${s.result.status}`)).toEqual([
      "live_look:done", "voice:done", "live_turn:done", "live_hand:done",
    ]);
  });

  it("gives the moves their full 60 seconds as well when the voice test runs", async () => {
    const clock = makeClock();
    const slow = {
      live_look: runner(result("live_look", 0.05), clock, 20_000),
      live_turn: runner(result("live_turn", 0.05), clock, 20_000),
      live_hand: runner(result("live_hand", 0.05), clock, 20_000),
    };
    // A voice step of 19 s, as measured on this laptop during a two-browser call, leaves the moves their 60 s.
    const voice = runner(result("voice", 0.1), clock, 19_000);
    const report = await runAgent(input({ kind: "live", consent: true, hasFace: true, sha256: null, now: clock.now, runners: { ...slow, voice } }));
    expect(testsRun(report.steps)).toEqual(["live_look", "voice", "live_turn", "live_hand"]);
  });

  it("a failed voice test does not stop the moves", async () => {
    const clock = makeClock();
    const voice = vi.fn(async () => {
      throw new PlainError("Could not reach the model server. Check the connection and the server address.");
    });
    const report = await runAgent(
      input({ kind: "live", consent: true, hasFace: true, sha256: null, now: clock.now, runners: { ...liveRunners(clock), voice } }),
    );
    expect(report.steps.map((s) => `${s.test}:${s.result.status}`)).toEqual([
      "live_look:done", "voice:failed", "live_turn:done", "live_hand:done",
    ]);
    expect(report.steps[1]?.result.finding).toBe("Could not reach the model server. Check the connection and the server address.");
    expect(report.answer).toBe("inconclusive");
  });
});
