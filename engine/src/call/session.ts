// The live check over a call (CLAUDE.md section 4, feature 2). The person running the check tracks the face in the
// video they receive; the person being checked only sees the instructions. Nothing is tracked on the other
// person's device, and no image is ever sent: only the instruction sentences and "check started / ended".

import { PlainError } from "../errors";
import type { Frame } from "../live/analyze";
import type { LiveSession } from "../live/runners";
import { liveWords } from "../words";
import { type Call, type CallMessage, callWords } from "./room";

/** What the person being checked can receive. */
export type CheckMessage = { type: "check-started" } | { type: "instruct"; text: string } | { type: "check-ended" };

/**
 * The only sentences the other page will show. A link can be opened by anyone, so a page never shows free text from
 * the other side: otherwise a scammer running the "check" could put their own words, such as a request for an OTP,
 * on the screen of the person they call, under our name.
 */
export const INSTRUCTIONS: ReadonlySet<string> = new Set([liveWords.look, liveWords.turn, liveWords.hand, liveWords.again]);

/** The part of LiveTracker this needs. */
export interface FrameSource {
  observe(video: HTMLVideoElement, withHands?: boolean): Frame;
}

export interface RemoteSessionOptions {
  call: Call;
  /** The face and hand tracker, already created. */
  tracker: FrameSource;
  /** The <video> element that plays the other person's stream (call.remoteStream). */
  video: HTMLVideoElement;
  /** Shows the instruction on this screen too. */
  show?: (text: string) => void;
  /** Every frame seen, for fitting the limits later. Numbers only, never images. */
  onFrames?: (test: string, frames: Frame[]) => void;
}

export interface RemoteLiveSession extends LiveSession {
  /** Tells the other person's page that a check is running. Sent once. The first instruction sends it too. */
  start(): void;
  /** Tells the other person's page that the check is over. Sent once; nothing is sent after it. */
  end(): void;
}

/** A LiveSession for liveRunners that watches the other person's video and sends them the instructions. */
export function remoteLiveSession(o: RemoteSessionOptions): RemoteLiveSession {
  let started = false;
  let ended = false;
  const start = (): void => {
    if (started || ended) return;
    started = true;
    o.call.send({ type: "check-started" });
  };
  return {
    observe(withHands) {
      // Once the call is over there is no video to watch: the move stops with the reason as its finding.
      if (o.call.state === "ended") throw o.call.error ?? new PlainError(callWords.closed);
      return o.tracker.observe(o.video, withHands);
    },
    instruct(text) {
      o.show?.(text);
      if (ended) return;
      start();
      o.call.send({ type: "instruct", text });
    },
    onFrames: o.onFrames,
    start,
    end() {
      if (ended) return;
      ended = true;
      if (started) o.call.send({ type: "check-ended" });
    },
  };
}

/**
 * For the person being checked: calls handler when a check starts, for each instruction to show, and when the
 * check ends. Instructions outside INSTRUCTIONS are dropped. Returns a function that stops listening.
 */
export function onInstruction(call: Call, handler: (message: CheckMessage) => void): () => void {
  return call.onMessage((m: CallMessage) => {
    if (m.type === "check-started" || m.type === "check-ended") handler({ type: m.type });
    else if (m.type === "instruct" && typeof m.text === "string" && INSTRUCTIONS.has(m.text)) handler({ type: "instruct", text: m.text });
  });
}
