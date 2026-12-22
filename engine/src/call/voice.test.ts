import { afterEach, describe, expect, it, vi } from "vitest";
import { PlainError } from "../errors";
import { liveWords } from "../words";
import { type Call, callWords } from "./room";
import { type SoundRecorderParts, callVoiceRunner, recordSound } from "./voice";

/** A MediaRecorder stand-in: gives one chunk when stopped, or ends early when the test says so. */
class FakeRecorder {
  static isTypeSupported = (type: string) => type === "audio/webm;codecs=opus";
  static last: FakeRecorder | null = null;
  state: "inactive" | "recording" = "inactive";
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly stream: MediaStream, options?: { mimeType?: string }) {
    this.mimeType = options?.mimeType ?? "";
    FakeRecorder.last = this;
  }
  start() {
    this.state = "recording";
  }
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["opus bytes"]) });
    this.onstop?.();
  }
}

const track = (kind: string, readyState = "live") => ({ kind, readyState }) as unknown as MediaStreamTrack;
const stream = (...tracks: MediaStreamTrack[]) =>
  ({ getAudioTracks: () => tracks.filter((t) => t.kind === "audio") }) as unknown as MediaStream;
const parts: SoundRecorderParts = {
  Recorder: FakeRecorder as unknown as typeof MediaRecorder,
  streamOf: (tracks) => stream(...tracks),
};

afterEach(() => vi.useRealTimers());

describe("recording the other person's sound", () => {
  it("records only the sound tracks for the given time, in memory", async () => {
    vi.useFakeTimers();
    const clip = recordSound(stream(track("video"), track("audio")), 8000, new AbortController().signal, parts);
    expect(FakeRecorder.last?.mimeType).toBe("audio/webm;codecs=opus");
    expect((FakeRecorder.last?.stream.getAudioTracks() ?? []).length).toBe(1);
    await vi.advanceTimersByTimeAsync(8000);
    const blob = await clip;
    expect(blob.size).toBeGreaterThan(0);
    expect(blob.type).toBe("audio/webm;codecs=opus");
  });

  it("says there is no sound when the stream has no live sound track", async () => {
    await expect(recordSound(stream(track("video")), 8000, new AbortController().signal, parts)).rejects.toThrow(liveWords.noSound);
    await expect(recordSound(stream(track("audio", "ended")), 8000, new AbortController().signal, parts)).rejects.toThrow(liveWords.noSound);
    await expect(recordSound(stream(track("audio")), 8000, new AbortController().signal, null)).rejects.toThrow(liveWords.noSound);
  });

  it("never gives a clip cut short: a sound track that ends early is no sound", async () => {
    vi.useFakeTimers();
    const clip = recordSound(stream(track("audio")), 8000, new AbortController().signal, parts);
    clip.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(3000);
    FakeRecorder.last?.stop(); // the track ended
    await expect(clip).rejects.toThrow(liveWords.noSound);
  });

  it("stops and drops the sound when the check is stopped", async () => {
    vi.useFakeTimers();
    const stop = new AbortController();
    const clip = recordSound(stream(track("audio")), 8000, stop.signal, parts);
    clip.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(2000);
    stop.abort(new PlainError(callWords.left));
    await expect(clip).rejects.toThrow(callWords.left);
    expect(FakeRecorder.last?.state).toBe("inactive");
  });
});

describe("the voice test over a call", () => {
  const call = (state: "connected" | "ended", error: PlainError | null = null) => ({ state, error }) as unknown as Call;

  it("gives the call's reason when the other person left while it recorded, and sends nothing", async () => {
    vi.useFakeTimers();
    const fetchFn = vi.fn();
    const c = { state: "connected", error: null as PlainError | null };
    const run = callVoiceRunner({
      call: c as unknown as Call, stream: stream(track("audio")), instruct: () => undefined, baseUrl: "/api", consent: true,
      fetch: fetchFn as unknown as typeof fetch, parts,
    });
    const result = run(new AbortController().signal);
    result.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(3000);
    Object.assign(c, { state: "ended", error: new PlainError(callWords.left) });
    FakeRecorder.last?.stop();
    await expect(result).rejects.toThrow(callWords.left);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("does not start once the call is over", async () => {
    const said: string[] = [];
    const run = callVoiceRunner({
      call: call("ended", new PlainError(callWords.left)), stream: stream(track("audio")), instruct: (t) => said.push(t),
      baseUrl: "/api", consent: true, parts,
    });
    await expect(run()).rejects.toThrow(callWords.left);
    expect(said).toEqual([]);
  });
});
