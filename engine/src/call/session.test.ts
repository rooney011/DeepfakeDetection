import { describe, expect, it } from "vitest";
import type { Frame } from "../live/analyze";
import { liveRunners } from "../live/runners";
import { liveWords } from "../words";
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
    expect([...INSTRUCTIONS]).toEqual([liveWords.look, liveWords.turn, liveWords.hand, liveWords.again]);
    checker.close();
    checked.close();
  });

  it("watches the received video with the tracker", async () => {
    const { checker, checked } = await pair();
    const t = tracker();
    const session = remoteLiveSession({ call: checker, tracker: t, video });
    expect(session.observe(true).face).not.toBeNull();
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
