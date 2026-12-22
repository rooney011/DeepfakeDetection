import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAgent } from "../agent";
import { LIVE, LIVE_TIME_BUDGET_MS } from "../thresholds";
import { liveWords } from "../words";
import type { Frame } from "./analyze";
import { handDone, lookDone, turnDone } from "./analyze";
import { type LiveSession, collect, liveRunners } from "./runners";

const frame = (extra: Partial<Frame> = {}): Frame => ({ t: 0, face: { x: 0, y: 0, w: 100, h: 100 }, yaw: 0, handOverFace: false, ...extra });

function clock() {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => void (t += ms) };
}

describe("collect", () => {
  it("stops as soon as the move is done, after one instruction", async () => {
    const said: string[] = [];
    const c = clock();
    let n = 0;
    const frames = await collect({ observe: () => frame({ yaw: n++ === 5 ? 40 : 0 }), done: turnDone, instruct: (s) => said.push(s), first: liveWords.turn, ...c });
    expect(said).toEqual([liveWords.turn]);
    expect(frames.length).toBe(7);
  });

  it("asks once more after 10 seconds, then gives up", async () => {
    const said: string[] = [];
    const c = clock();
    const frames = await collect({ observe: () => frame(), done: turnDone, instruct: (s) => said.push(s), first: liveWords.turn, ...c });
    expect(said).toEqual([liveWords.turn, liveWords.again]);
    expect(c.now()).toBe(20_000);
    expect(frames.length).toBe(200);
  });

  it("skips a moment with nothing new to see: it is not a frame, and does not end the move", async () => {
    const c = clock();
    let n = 0;
    const done = vi.fn((f: Frame[]) => f.length >= 3);
    // Frames, then two samples with nothing new, then frames again.
    const frames = await collect({ observe: () => ([2, 3].includes(n++) ? null : frame({ t: n })), done, instruct: () => undefined, first: liveWords.look, ...c });
    expect(frames.map((f) => f.t)).toEqual([1, 2, 5]);
    expect(done).toHaveBeenCalledTimes(3);
    expect(c.now()).toBe(400); // the skipped samples still wait their turn
  });

  it("asks once more and gives up when there is never anything new to see", async () => {
    const said: string[] = [];
    const c = clock();
    const frames = await collect({ observe: () => null, done: () => true, instruct: (s) => said.push(s), first: liveWords.turn, ...c });
    expect(frames).toEqual([]);
    expect(said).toEqual([liveWords.turn, liveWords.again]);
  });

  it("keeps watching while the face is lost under the hand, until it is seen clear again", async () => {
    const box = (x: number) => ({ x, y: 100, w: 100, h: 120 });
    const script: Partial<Frame>[] = [
      { face: box(100) },
      { face: box(100), handOverFace: true },
      { face: null, yaw: null, handOverFace: true },
      { face: null, yaw: null, handOverFace: true },
      { face: box(170), handOverFace: true },
      { face: box(100) },
      { face: box(100) },
      { face: box(100) },
    ];
    let n = 0;
    const frames = await collect({ observe: () => frame(script[n++] ?? {}), done: handDone, instruct: () => undefined, first: liveWords.hand, ...clock() });
    expect(frames.length).toBe(8);
  });

  describe("when stopped", () => {
    it("observes and instructs no more once the signal is aborted, and throws", async () => {
      const controller = new AbortController();
      const said: string[] = [];
      let observed = 0;
      const c = clock();
      const run = collect({
        observe: () => {
          if (++observed === 3) controller.abort();
          return frame();
        },
        done: turnDone,
        instruct: (s) => said.push(s),
        first: liveWords.turn,
        signal: controller.signal,
        ...c,
      });
      await expect(run).rejects.toThrow();
      expect(observed).toBe(3);
      expect(said).toEqual([liveWords.turn]);
    });

    it("does not ask once more when stopped at the end of the first wait", async () => {
      const controller = new AbortController();
      const said: string[] = [];
      let t = 0;
      let observed = 0;
      const run = collect({
        observe: () => (observed++, frame()),
        done: turnDone,
        instruct: (s) => said.push(s),
        first: liveWords.turn,
        signal: controller.signal,
        now: () => t,
        sleep: async (ms) => {
          t += ms;
          if (t >= 10_000) controller.abort();
        },
      });
      await expect(run).rejects.toThrow();
      expect(said).toEqual([liveWords.turn]);
      expect(observed).toBe(100);
    });

    it("throws before anything when already aborted", async () => {
      const controller = new AbortController();
      controller.abort();
      const observe = vi.fn(() => frame());
      const instruct = vi.fn();
      await expect(collect({ observe, done: turnDone, instruct, first: liveWords.turn, signal: controller.signal, ...clock() })).rejects.toThrow();
      expect(observe).not.toHaveBeenCalled();
      expect(instruct).not.toHaveBeenCalled();
    });

    it("returns nothing when stopped just as the move finished", async () => {
      const controller = new AbortController();
      const run = collect({
        observe: () => {
          controller.abort();
          return frame();
        },
        done: () => true,
        instruct: () => undefined,
        first: liveWords.look,
        signal: controller.signal,
        ...clock(),
      });
      await expect(run).rejects.toThrow();
    });
  });
});

describe("when a move is done", () => {
  it("look: enough frames with a face", () => {
    expect(lookDone(Array.from({ length: 9 }, () => frame()))).toBe(false);
    expect(lookDone(Array.from({ length: 10 }, () => frame()))).toBe(true);
  });

  it("turn: past 30 degrees and back to the front", () => {
    expect(turnDone([frame({ yaw: 35 })])).toBe(false);
    expect(turnDone([frame({ yaw: 35 }), frame({ yaw: 5 })])).toBe(true);
  });

  it("hand: covered the face for a few frames, then the face was seen clear of it for a few frames in a row", () => {
    const clear = Array.from({ length: LIVE.handClearFrames }, () => frame());
    const covered = Array.from({ length: LIVE.handCoverFrames }, () => frame({ handOverFace: true, faceChange: 0.4 }));
    expect(handDone(covered)).toBe(false);
    expect(handDone([...covered, ...clear.slice(1)])).toBe(false);
    expect(handDone([...covered, ...clear])).toBe(true);
    // One hand frame is not a hand passing across the face.
    expect(handDone([frame({ handOverFace: true }), ...clear])).toBe(false);
    // A face lost under the hand is not the hand gone.
    expect(handDone([...covered, ...clear.slice(1), frame({ face: null, yaw: null })])).toBe(false);
  });
});

describe("live runners", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** A pretend call. Each instruction starts that move's script again from its first frame. */
  function call(script: Partial<Record<string, (i: number) => Partial<Frame>>>) {
    let move = "";
    let i = 0;
    const said: string[] = [];
    const observed: string[] = [];
    const saved: Record<string, Frame[]> = {};
    const session: LiveSession = {
      observe: () => {
        observed.push(move);
        return frame({ t: i * 100, ...script[move]?.(i++) });
      },
      instruct: (text) => {
        said.push(text);
        if (text !== liveWords.again) {
          move = text;
          i = 0;
        }
      },
      onFrames: (test, frames) => {
        saved[test] = frames;
      },
    };
    return { session, said, observed, saved };
  }

  /** Runs a runner to the end on the fake clock. */
  async function finish<T>(running: Promise<T>): Promise<T> {
    const settled = running.then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
    await vi.advanceTimersByTimeAsync(25_000);
    const outcome = await settled;
    if ("error" in outcome) throw outcome.error;
    return outcome.value;
  }

  it("measure the head turn from where the head rested while looking at the camera", async () => {
    const yaws = [15, 25, 35, 45, 35, 25, 15];
    const c = call({ [liveWords.look]: () => ({ yaw: 15 }), [liveWords.turn]: (i) => ({ yaw: yaws[i] ?? 15 }) });
    const runners = liveRunners(c.session);
    expect((await finish(runners.live_look())).sign).toBe("none");
    const turn = await finish(runners.live_turn());
    expect(turn.sign).toBe("none");
    // Back at the resting 15 degrees counts as back, so the move ends without asking again.
    expect(c.said).toEqual([liveWords.look, liveWords.turn]);
    expect(c.saved.live_turn?.length).toBe(yaws.length);
  });

  it("do not pass a head held off to one side that never turned", async () => {
    const c = call({ [liveWords.look]: () => ({ yaw: 32 }), [liveWords.turn]: () => ({ yaw: 32 }) });
    const runners = liveRunners(c.session);
    await finish(runners.live_look());
    const turn = await finish(runners.live_turn());
    expect(turn.sign).toBe("not_useful");
    expect(turn.finding).toBe(liveWords.didNotTurn);
  });

  it("measure the turn from where the head settled, not from where it was when the look began", async () => {
    // Still looking 15 degrees to one side when the instruction appears, facing the camera 6 frames later.
    // Then a real 40-degree turn to that same side, and back.
    const yaws = [0, 10, 20, 30, 40, 30, 20, 10, 0];
    const c = call({ [liveWords.look]: (i) => ({ yaw: i < 6 ? 15 : 0 }), [liveWords.turn]: (i) => ({ yaw: yaws[i] ?? 0 }) });
    const runners = liveRunners(c.session);
    expect((await finish(runners.live_look())).sign).toBe("none");
    expect(c.saved.live_look?.length).toBe(11); // waited for 5 frames in a row facing the camera
    const turn = await finish(runners.live_turn());
    expect(turn).toMatchObject({ sign: "none", finding: liveWords.steady });
    // The turn ended when the head came back, without asking again.
    expect(c.said).toEqual([liveWords.look, liveWords.turn]);
    expect(c.saved.live_turn?.length).toBe(yaws.length);
  });

  it("measure from the camera's axis when the look move has not run", async () => {
    const yaws = [0, 15, 30, 45, 30, 15, 0];
    const c = call({ [liveWords.turn]: (i) => ({ yaw: yaws[i] ?? 0 }) });
    const turn = await finish(liveRunners(c.session).live_turn());
    expect(turn.sign).toBe("none");
    expect(c.said).toEqual([liveWords.turn]);
    expect(c.saved.live_turn?.length).toBe(yaws.length);
  });

  it("stop at once when the agent stops waiting, without saving frames", async () => {
    const c = call({ [liveWords.hand]: () => ({}) });
    const controller = new AbortController();
    const running = liveRunners(c.session).live_hand(controller.signal);
    const settled = running.then(
      () => "finished",
      () => "stopped",
    );
    await vi.advanceTimersByTimeAsync(1_000);
    const before = c.observed.length;
    expect(before).toBeGreaterThan(0);
    controller.abort();
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await settled).toBe("stopped");
    expect(c.observed.length).toBe(before);
    expect(c.said).toEqual([liveWords.hand]);
    expect(c.saved).toEqual({});
  });

  it("stop after the first move when no face is seen, and show and save nothing after the report", async () => {
    // No face ever: the look move uses its 20 seconds, then the agent asks for nothing more.
    const c = call({ [liveWords.look]: () => ({ face: null, yaw: null }), [liveWords.turn]: () => ({ face: null, yaw: null }), [liveWords.hand]: () => ({ face: null, yaw: null }) });
    let reported = false;
    const late: string[] = [];
    const session: LiveSession = {
      observe: (hands) => (reported && late.push("observe"), c.session.observe(hands)),
      instruct: (text) => (reported && late.push(text), c.session.instruct(text)),
      onFrames: (test, frames) => (reported && late.push(test), c.session.onFrames?.(test, frames)),
    };
    const running = runAgent({ kind: "live", consent: false, hasFace: true, sha256: null, runners: liveRunners(session) }).then((r) => {
      reported = true;
      return r;
    });
    await vi.advanceTimersByTimeAsync(LIVE_TIME_BUDGET_MS + 1_000);
    const report = await running;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(report.steps.map((s) => s.test)).toEqual(["live_look", "voice"]); // voice: skipped, not allowed
    expect(report.answer).toBe("inconclusive");
    expect(c.said).not.toContain(liveWords.turn);
    expect(c.said).not.toContain(liveWords.hand);
    expect(late).toEqual([]);
    expect(c.saved.live_turn).toBeUndefined();
    expect(c.saved.live_hand).toBeUndefined();
  });

  it("never find no sign when the hand was seen in one frame only, or the face never came back after it", async () => {
    const turnYaws = [0, 10, 20, 35, 40, 30, 15, 5, 0];
    const lostForGood = (i: number): Partial<Frame> => (i < 10 ? {} : i < 20 ? { face: null, yaw: null, handOverFace: true } : { face: null, yaw: null });
    const oneFrame = (i: number): Partial<Frame> => ({ handOverFace: i === 12 });
    for (const hand of [oneFrame, lostForGood]) {
      const c = call({ [liveWords.look]: () => ({}), [liveWords.turn]: (i) => ({ yaw: turnYaws[i] ?? 0 }), [liveWords.hand]: hand });
      const running = runAgent({ kind: "live", consent: false, hasFace: true, sha256: null, runners: liveRunners(c.session) });
      await vi.advanceTimersByTimeAsync(LIVE_TIME_BUDGET_MS + 1_000);
      const report = await running;
      expect(report.steps.map((s) => `${s.test}:${s.result.status}:${s.result.sign}`)).toEqual([
        "live_look:done:none",
        "live_turn:done:none",
        "live_hand:done:not_useful",
        "voice:skipped:not_useful",
      ]);
      expect(report.steps[2]?.result.finding).toBe(liveWords.noHand);
      expect(report.answer).toBe("inconclusive");
    }
  });

  it("still work when the agent passes no signal", async () => {
    const c = call({ [liveWords.look]: () => ({}) });
    const look = await finish(liveRunners(c.session).live_look());
    expect(look.id).toBe("live_look");
    expect(c.saved.live_look?.length).toBe(LIVE.lookFrames);
  });
});
