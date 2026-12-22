import { afterEach, describe, expect, it, vi } from "vitest";
import { runAgent } from "../agent";
import { isPlainError } from "../errors";
import type { Frame } from "../live/analyze";
import { liveRunners } from "../live/runners";
import { LIVE, LIVE_TIME_BUDGET_MS } from "../thresholds";
import { failedFinding, liveWords } from "../words";
import { fakeNetwork, fakeStream, fakeTrack, settle } from "./fakes";
import { type Call, callWords, joinCall, makeRoomCode } from "./room";
import { type CheckMessage, INSTRUCTIONS, type FrameSource, onInstruction, remoteLiveSession } from "./session";

async function pair() {
  const fake = fakeNetwork();
  const code = makeRoomCode();
  const join = (name: string): Call =>
    joinCall({
      serverUrl: "https://dfd.example.test",
      code,
      localStream: fakeStream(fakeTrack("video", `${name}-video`)),
      WebSocketImpl: fake.WebSocketImpl,
      PeerConnectionImpl: fake.PeerConnectionImpl,
      fetchImpl: fake.fetchImpl,
    });
  const checker = join("checker");
  await settle();
  const checked = join("checked");
  await settle();
  expect([checker.state, checked.state]).toEqual(["connected", "connected"]);
  return { checker, checked };
}

const video = {} as HTMLVideoElement;
const faceFrame = (): Frame => ({ t: 0, face: { x: 100, y: 80, w: 200, h: 240 }, yaw: 0, handOverFace: false });

function tracker(): FrameSource & { seen: { video: HTMLVideoElement; withHands: boolean | undefined }[] } {
  const seen: { video: HTMLVideoElement; withHands: boolean | undefined }[] = [];
  return {
    seen,
    observe(v, withHands) {
      seen.push({ video: v, withHands });
      return faceFrame();
    },
  };
}

/** A <video> whose count of pictures shown is whatever `count()` says. */
const countingVideo = (count: () => number): HTMLVideoElement =>
  ({ getVideoPlaybackQuality: () => ({ totalVideoFrames: count() }) }) as unknown as HTMLVideoElement;

afterEach(() => {
  vi.useRealTimers();
});

describe("the live check over a call", () => {
  it("the other person's page sees the check start, each instruction, and the end", async () => {
    const { checker, checked } = await pair();
    const got: CheckMessage[] = [];
    onInstruction(checked, (m) => got.push(m));
    const shown: string[] = [];
    const session = remoteLiveSession({ call: checker, tracker: tracker(), video, show: (t) => shown.push(t) });
    session.start();
    session.instruct(liveWords.turn);
    session.instruct(liveWords.again);
    session.end();
    session.end();
    session.instruct(liveWords.hand); // after the end: shown here, not sent
    await settle();
    expect(got).toEqual([
      { type: "check-started" },
      { type: "instruct", text: liveWords.turn },
      { type: "instruct", text: liveWords.again },
      { type: "check-ended" },
    ]);
    expect(shown).toEqual([liveWords.turn, liveWords.again, liveWords.hand]);
    checker.close();
    checked.close();
  });

  it("the first instruction also says the check started", async () => {
    const { checker, checked } = await pair();
    const got: CheckMessage[] = [];
    onInstruction(checked, (m) => got.push(m));
    remoteLiveSession({ call: checker, tracker: tracker(), video }).instruct(liveWords.look);
    await settle();
    expect(got).toEqual([{ type: "check-started" }, { type: "instruct", text: liveWords.look }]);
    checker.close();
    checked.close();
  });

  it("the other page shows only our own instruction sentences, never free text", async () => {
    const { checker, checked } = await pair();
    const got: CheckMessage[] = [];
    onInstruction(checked, (m) => got.push(m));
    checker.send({ type: "instruct", text: "Type your OTP here to finish the check." });
    checker.send({ type: "instruct", text: 42 });
    checker.send({ type: "something-else" });
    await settle();
    expect(got).toEqual([]);
    expect([...INSTRUCTIONS]).toEqual([liveWords.look, liveWords.turn, liveWords.hand, liveWords.again, liveWords.count]);
    checker.close();
    checked.close();
  });

  it("watches the received video with the tracker", async () => {
    const { checker, checked } = await pair();
    const t = tracker();
    const session = remoteLiveSession({ call: checker, tracker: t, video });
    expect(session.observe(true)?.face).toBeTruthy();
    session.observe(false);
    expect(t.seen).toEqual([{ video, withHands: true }, { video, withHands: false }]);
    checker.close();
    checked.close();
  });

  it("once the other person left, a move stops with that reason", async () => {
    const { checker, checked } = await pair();
    const session = remoteLiveSession({ call: checker, tracker: tracker(), video });
    checked.close();
    await checker.ended;
    expect(() => session.observe(false)).toThrow(callWords.left);
  });

  it("skips a picture it has already seen, and fails the move once the video has stalled", async () => {
    const { checker, checked } = await pair();
    const t = tracker();
    const counts = [1, 2, 3, 3, 3, 3];
    let reads = 0;
    let clock = 0;
    const session = remoteLiveSession({ call: checker, tracker: t, video: countingVideo(() => counts[reads++] ?? 3), now: () => clock });
    const seen = [0, 100, 200, 300, 400].map((ms) => ((clock = ms), session.observe(false)));
    expect(seen.map((f) => (f === null ? "none" : "frame"))).toEqual(["frame", "frame", "frame", "none", "none"]);
    expect(t.seen.length).toBe(3); // the tracker never read the same picture twice
    clock = 200 + LIVE.stalledMs - 1;
    expect(session.observe(false)).toBeNull();
    clock = 200 + LIVE.stalledMs; // 3 seconds after the last new picture
    let thrown: unknown;
    try {
      session.observe(false);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(isPlainError(thrown)).toBe(false); // the step then reads "This test could not finish."
    expect(t.seen.length).toBe(3);
    checker.close();
    checked.close();
  });

  it("goes on again when new pictures come before the video counts as stalled", async () => {
    const { checker, checked } = await pair();
    const t = tracker();
    const counts = [5, 6, 6, 6, 7];
    let reads = 0;
    let clock = 0;
    const session = remoteLiveSession({ call: checker, tracker: t, video: countingVideo(() => counts[reads++] ?? 7), now: () => clock });
    const seen = [0, 100, 1000, 2000, 2900].map((ms) => ((clock = ms), session.observe(false) === null ? "none" : "frame"));
    expect(seen).toEqual(["frame", "frame", "none", "none", "frame"]);
    clock = 2900 + LIVE.stalledMs - 1;
    expect(session.observe(false)).toBeNull();
    checker.close();
    checked.close();
  });

  it("reads every sample, as before, when the browser's count never moves or is missing", async () => {
    const { checker, checked } = await pair();
    let clock = 0;
    const stuck = tracker();
    const neverMoves = remoteLiveSession({ call: checker, tracker: stuck, video: countingVideo(() => 0), now: () => clock });
    const noCount = tracker();
    const missing = remoteLiveSession({ call: checker, tracker: noCount, video: {} as HTMLVideoElement, now: () => clock });
    for (const ms of [0, 1000, 5000, 60_000]) {
      clock = ms;
      expect(neverMoves.observe(false)).not.toBeNull();
      expect(missing.observe(false)).not.toBeNull();
    }
    expect([stuck.seen.length, noCount.seen.length]).toEqual([4, 4]);
    checker.close();
    checked.close();
  });

  it("a video that freezes during the head turn fails the move: the person is not blamed for not turning", async () => {
    const { checker, checked } = await pair();
    vi.useFakeTimers();
    let move = "";
    let count = 0;
    let turnReads = 0;
    // New pictures until the third sample of the head turn, then the same picture for good.
    const video = countingVideo(() => ((move === liveWords.turn && ++turnReads > 3) || move === liveWords.hand ? count : ++count));
    const session = remoteLiveSession({ call: checker, tracker: tracker(), video, show: (text) => (move = text === liveWords.again ? move : text) });
    const running = runAgent({ kind: "live", consent: false, hasFace: true, sha256: null, runners: liveRunners(session) });
    await vi.advanceTimersByTimeAsync(LIVE_TIME_BUDGET_MS + 1_000);
    const report = await running;
    expect(report.steps.map((s) => `${s.test}:${s.result.status}`)).toEqual(["live_look:done", "live_turn:failed", "live_hand:failed", "voice:skipped"]);
    expect(report.steps[1]?.result.finding).toBe(failedFinding);
    expect(report.answer).toBe("inconclusive");
    expect(report.reason).toBe("Some tests could not finish, so there is not enough to go on.");
    vi.useRealTimers();
    checker.close();
    checked.close();
  });

  it("runs a real live move: the look test's instruction reaches the other page", async () => {
    const { checker, checked } = await pair();
    const got: CheckMessage[] = [];
    onInstruction(checked, (m) => got.push(m));
    const frames: Record<string, Frame[]> = {};
    const session = remoteLiveSession({ call: checker, tracker: tracker(), video, onFrames: (test, f) => (frames[test] = f) });
    const result = await liveRunners(session).live_look();
    session.end();
    await settle();
    expect(result.id).toBe("live_look");
    expect(frames.live_look?.length).toBeGreaterThanOrEqual(10);
    expect(got).toEqual([{ type: "check-started" }, { type: "instruct", text: liveWords.look }, { type: "check-ended" }]);
    checker.close();
    checked.close();
  });
});
