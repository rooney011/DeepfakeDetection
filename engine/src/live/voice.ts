// The voice test inside the live call. Only with the checker's tick (CLAUDE.md rule 7), and the other person was told
// on the join screen before joining. Their screen asks them to count out loud while the checker's browser records
// about 8 seconds of their sound from the call; the clip is sent once to the model server's voice test, then dropped.
// It lives in memory only, and nothing about it is logged.

import type { TestResult } from "@dfd/contract";
import type { Runner } from "../agent";
import { PlainError } from "../errors";
import { remoteWords, serverRunners } from "../remote/client";
import { LIVE } from "../thresholds";
import { liveWords } from "../words";

export interface LiveVoiceOptions {
  /** Shows the instruction on this screen and sends it to the other person (LiveSession.instruct). */
  instruct: (text: string) => void;
  /**
   * Records this many milliseconds of the other person's sound, in memory. Must reject once the signal is aborted,
   * and must not resolve with a clip that was cut short.
   */
  record: (ms: number, signal: AbortSignal) => Promise<Blob>;
  /** Address of the model server. */
  baseUrl: string;
  /** The checker ticked "Also test their voice on our server". Without it nothing is recorded or sent. */
  consent: boolean;
  /** Only tests replace it. */
  fetch?: typeof fetch;
}

/** The agent's voice test for a live check. */
export function liveVoiceRunner(o: LiveVoiceOptions): Runner {
  return async (signal) => {
    // Second guard for rule 7: the agent already skips server tests without consent. Checked before recording.
    if (o.consent !== true) throw new PlainError(remoteWords.noConsent);
    const stop = signal ?? new AbortController().signal;
    stop.throwIfAborted();
    const started = Date.now();
    o.instruct(liveWords.count);
    const clip = await o.record(LIVE.voiceSeconds * 1000, stop);
    stop.throwIfAborted(); // stopped while recording: nothing is sent
    if (clip.size === 0) throw new PlainError(liveWords.noSound);
    const result = await serverRunners({ baseUrl: o.baseUrl, file: clip, consent: true, fetch: o.fetch }).voice(stop);
    return asSample(result, Date.now() - started);
  };
}

/**
 * The voice model was fitted on voice notes and files, never on call sound, which the call compresses and
 * echo-cancels. So in a live check its result is a sample whatever the server says (CLAUDE.md rule 1).
 * Its time is the whole step, recording included, not only the server's.
 */
const asSample = (result: TestResult, ms: number): TestResult => ({ ...result, source: "sample", ms: Math.max(0, ms) });
