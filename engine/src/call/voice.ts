// Records the other person's sound from the call for the live voice test (live/voice.ts). Browser only.
// The clip is kept in memory, handed to the voice test once, and never stored or logged.

import type { Runner } from "../agent";
import { PlainError } from "../errors";
import { liveVoiceRunner } from "../live/voice";
import { liveWords } from "../words";
import { type Call, callWords } from "./room";

/** Containers tried in order. The model server reads them all with FFmpeg; webm/opus is what Chromium makes. */
const SOUND_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"] as const;

/** The parts of the browser this needs. Only tests replace them. */
export interface SoundRecorderParts {
  Recorder: typeof MediaRecorder;
  /** A stream with only these tracks, so the video is never recorded. */
  streamOf: (tracks: MediaStreamTrack[]) => MediaStream;
}

const browserParts = (): SoundRecorderParts | null =>
  typeof MediaRecorder === "function" && typeof MediaStream === "function"
    ? { Recorder: MediaRecorder, streamOf: (tracks) => new MediaStream(tracks) }
    : null;

/**
 * Records ms milliseconds of the stream's sound into memory. Rejects with "No sound came from the other person to
 * test." when there is no live sound track, or when the recording stops before its time (the track ended). When the
 * signal is aborted, it stops, drops what it had and rejects with the signal's reason.
 */
export function recordSound(
  stream: MediaStream,
  ms: number,
  signal: AbortSignal,
  parts: SoundRecorderParts | null = browserParts(),
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const tracks = stream.getAudioTracks().filter((track) => track.readyState === "live");
    if (parts === null || tracks.length === 0) return reject(new PlainError(liveWords.noSound));
    const type = SOUND_TYPES.find((t) => parts.Recorder.isTypeSupported?.(t));
    let recorder: MediaRecorder;
    try {
      recorder = new parts.Recorder(parts.streamOf(tracks), type ? { mimeType: type } : undefined);
    } catch {
      return reject(new PlainError(liveWords.noSound));
    }
    let chunks: Blob[] = [];
    let finished = false;
    let timeUp = false;
    const end = (): void => {
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      if (recorder.state !== "inactive") recorder.stop();
    };
    const onAbort = (): void => {
      if (finished) return;
      end();
      chunks = [];
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      timeUp = true;
      if (recorder.state !== "inactive") recorder.stop();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
    recorder.ondataavailable = (event) => {
      if (!finished && event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      if (finished) return;
      end();
      const clip = new Blob(chunks, { type: recorder.mimeType || type || "audio/webm" });
      chunks = [];
      // Stopped before its time: the sound track ended (the other person left or turned the microphone off).
      if (timeUp) resolve(clip);
      else reject(new PlainError(liveWords.noSound));
    };
    recorder.onerror = () => {
      if (finished) return;
      end();
      chunks = [];
      reject(new PlainError(liveWords.noSound));
    };
    recorder.start();
  });
}

export interface CallVoiceOptions {
  call: Call;
  /** The other person's stream (call.remoteStream). Only its sound is recorded. */
  stream: MediaStream;
  /** The live session's instruct: shows the sentence here and sends it to the other person. */
  instruct: (text: string) => void;
  baseUrl: string;
  /** The checker ticked the voice test. */
  consent: boolean;
  /** Only tests replace these. */
  fetch?: typeof fetch;
  parts?: SoundRecorderParts | null;
}

/** The live check's voice test over a call: records the other person's sound, then sends it to the voice test. */
export function callVoiceRunner(o: CallVoiceOptions): Runner {
  const ended = (): void => {
    // As for the moves (session.ts): once the call is over, the call's reason is the step's finding.
    if (o.call.state === "ended") throw o.call.error ?? new PlainError(callWords.closed);
  };
  return liveVoiceRunner({
    instruct: (text) => {
      ended();
      o.instruct(text);
    },
    record: async (ms, signal) => {
      let clip: Blob;
      try {
        clip = await recordSound(o.stream, ms, signal, o.parts === undefined ? browserParts() : o.parts);
      } catch (error) {
        ended(); // the person left while we recorded: say that, not "no sound"
        throw error;
      }
      ended(); // the person left just as the recording ended: nothing is sent
      return clip;
    },
    baseUrl: o.baseUrl,
    consent: o.consent,
    fetch: o.fetch,
  });
}
