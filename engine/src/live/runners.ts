// Turns the live tracker into the agent's three live tests. Each test shows an instruction, watches the
// received video, asks once more if nothing happens within 10 seconds, then gives its result.
// When the agent stops waiting (the time is up, or the check was stopped), the move stops and shows nothing more.

import type { TestResult } from "@dfd/contract";
import type { Runner } from "../agent";
import { LIVE } from "../thresholds";
import { liveWords } from "../words";
import { type Frame, analyzeHand, analyzeLook, analyzeTurn, handDone, lookDone, restingYaw, turnDone } from "./analyze";

export interface CollectOptions {
  /** The next frame, or null when the video shows nothing new since the last one: that sample is skipped. */
  observe: () => Frame | null;
  done: (frames: Frame[]) => boolean;
  instruct: (text: string) => void;
  first: string;
  /** Once aborted, collect() throws and calls observe and instruct no more. */
  signal?: AbortSignal;
  waitMs?: number;
  stepMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** Never shown to anyone: the agent records a stopped move with its own sentence. */
function stopIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new Error("The live move was stopped.");
}

/** Frames until the move is done, asking once more after waitMs. Throws as soon as the signal is aborted. */
export async function collect(o: CollectOptions): Promise<Frame[]> {
  const waitMs = o.waitMs ?? LIVE.waitSeconds * 1000;
  const stepMs = o.stepMs ?? 100;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = o.now ?? (() => performance.now());
  const frames: Frame[] = [];
  moves: for (const text of [o.first, liveWords.again]) {
    stopIfAborted(o.signal);
    o.instruct(text);
    const start = now();
    while (now() - start < waitMs) {
      stopIfAborted(o.signal);
      const frame = o.observe();
      if (frame !== null) {
        frames.push(frame);
        if (o.done(frames)) break moves;
      }
      await sleep(stepMs);
    }
  }
  stopIfAborted(o.signal);
  return frames;
}

export interface LiveSession {
  /**
   * What the tracker sees in the other person's video right now. Hands are tracked only when asked: it is slow.
   * Null when the video has shown no new picture since the last call: nothing is recorded for that moment.
   * Throwing stops the move as not finished.
   */
  observe: (withHands: boolean) => Frame | null;
  /** Pavan's screen shows this and sends it to the other person. */
  instruct: (text: string) => void;
  /** Every frame seen, for fitting the limits later. Numbers only, never images. */
  onFrames?: (test: string, frames: Frame[]) => void;
}

export function liveRunners(s: LiveSession): { live_look: Runner; live_turn: Runner; live_hand: Runner } {
  // Where the head rests while facing the camera, from the look move (restingYaw: the last steady stretch, so a head
  // still turned away when the instruction appeared does not count). The head turn is measured from here, so a
  // camera off to one side neither fails a real turn nor passes a head that never moved. 0 until the look has run.
  let restYaw = 0;
  const run = (test: string, first: string, done: (f: Frame[]) => boolean, analyze: (f: Frame[]) => TestResult): Runner =>
    async (signal) => {
      const withHands = test === "live_hand";
      const frames = await collect({ observe: () => s.observe(withHands), done, instruct: s.instruct, first, signal });
      stopIfAborted(signal);
      s.onFrames?.(test, frames);
      return analyze(frames);
    };
  return {
    live_look: run("live_look", liveWords.look, lookDone, (frames) => {
      restYaw = restingYaw(frames);
      return analyzeLook(frames);
    }),
    live_turn: run("live_turn", liveWords.turn, (frames) => turnDone(frames, restYaw), (frames) => analyzeTurn(frames, restYaw)),
    live_hand: run("live_hand", liveWords.hand, handDone, analyzeHand),
  };
}
