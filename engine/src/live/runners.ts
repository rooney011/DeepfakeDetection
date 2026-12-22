// Turns the live tracker into the agent's three live tests. Each test shows an instruction, watches the
// received video, asks once more if nothing happens within 10 seconds, then gives its result.

import type { TestResult } from "@dfd/contract";
import type { Runner } from "../agent";
import { LIVE } from "../thresholds";
import { liveWords } from "../words";
import { type Frame, analyzeHand, analyzeLook, analyzeTurn, handDone, lookDone, turnDone } from "./analyze";

export interface CollectOptions {
  observe: () => Frame;
  done: (frames: Frame[]) => boolean;
  instruct: (text: string) => void;
  first: string;
  waitMs?: number;
  stepMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** Frames until the move is done, asking once more after waitMs. */
export async function collect(o: CollectOptions): Promise<Frame[]> {
  const waitMs = o.waitMs ?? LIVE.waitSeconds * 1000;
  const stepMs = o.stepMs ?? 100;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = o.now ?? (() => performance.now());
  const frames: Frame[] = [];
  for (const text of [o.first, liveWords.again]) {
    o.instruct(text);
    const start = now();
    while (now() - start < waitMs) {
      frames.push(o.observe());
      if (o.done(frames)) return frames;
      await sleep(stepMs);
    }
  }
  return frames;
}

export interface LiveSession {
  /** What the tracker sees in the other person's video right now. Hands are tracked only when asked: it is slow. */
  observe: (withHands: boolean) => Frame;
  /** Pavan's screen shows this and sends it to the other person. */
  instruct: (text: string) => void;
  /** Every frame seen, for fitting the limits later. Numbers only, never images. */
  onFrames?: (test: string, frames: Frame[]) => void;
}

export function liveRunners(s: LiveSession): { live_look: Runner; live_turn: Runner; live_hand: Runner } {
  const run = (test: string, first: string, done: (f: Frame[]) => boolean, analyze: (f: Frame[]) => TestResult): Runner =>
    async () => {
      const withHands = test === "live_hand";
      const frames = await collect({ observe: () => s.observe(withHands), done, instruct: s.instruct, first });
      s.onFrames?.(test, frames);
      return analyze(frames);
    };
  return {
    live_look: run("live_look", liveWords.look, lookDone, analyzeLook),
    live_turn: run("live_turn", liveWords.turn, turnDone, analyzeTurn),
    live_hand: run("live_hand", liveWords.hand, handDone, analyzeHand),
  };
}
