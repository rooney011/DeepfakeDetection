import { describe, expect, it } from "vitest";
import { liveWords } from "../words";
import type { Frame } from "./analyze";
import { handDone, lookDone, turnDone } from "./analyze";
import { collect } from "./runners";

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

  it("hand: covered the face, then moved away", () => {
    expect(handDone([frame({ handOverFace: true })])).toBe(false);
    expect(handDone([frame({ handOverFace: true }), frame()])).toBe(true);
  });
});
