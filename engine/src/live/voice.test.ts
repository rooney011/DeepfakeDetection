import type { TestResult } from "@dfd/contract";
import { describe, expect, it, vi } from "vitest";
import { PlainError } from "../errors";
import { remoteWords } from "../remote/client";
import { LIVE } from "../thresholds";
import { liveWords } from "../words";
import { liveVoiceRunner } from "./voice";

const server = (extra: Partial<TestResult> = {}): TestResult => ({
  id: "voice", source: "real", status: "done", probability: 0.07, sign: "none",
  finding: "The voice test found no sign that this voice was made by AI.", ms: 6500, ...extra,
});

function setup(options: { consent?: boolean; clip?: Blob; answer?: () => Promise<Response> } = {}) {
  const said: string[] = [];
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return options.answer ? options.answer() : new Response(JSON.stringify(server()), { status: 200 });
  });
  const record = vi.fn(async (_ms: number, _signal: AbortSignal) => options.clip ?? new Blob(["opus bytes"], { type: "audio/webm" }));
  const run = liveVoiceRunner({
    instruct: (text) => said.push(text),
    record,
    baseUrl: "/api",
    consent: options.consent ?? true,
    fetch: fetchFn as unknown as typeof fetch,
  });
  return { run, said, calls, record, fetchFn };
}

describe("the live voice test", () => {
  it("without the checker's tick, records nothing, asks nothing and sends nothing", async () => {
    const s = setup({ consent: false });
    await expect(s.run()).rejects.toThrow(remoteWords.noConsent);
    expect(s.record).not.toHaveBeenCalled();
    expect(s.said).toEqual([]);
    expect(s.fetchFn).not.toHaveBeenCalled();
  });

  it("asks the other person to count, records about 8 seconds, and sends it once to the voice test", async () => {
    const s = setup();
    const r = await s.run(new AbortController().signal);
    expect(s.said).toEqual([liveWords.count]);
    expect(s.record).toHaveBeenCalledTimes(1);
    expect(s.record.mock.calls[0]?.[0]).toBe(LIVE.voiceSeconds * 1000);
    expect(s.calls.map((c) => c.url)).toEqual(["/api/check/voice"]);
    const form = s.calls[0]?.init.body as FormData;
    expect(form.get("consent")).toBe("true");
    expect(r.probability).toBeCloseTo(0.07);
  });

  it("is always a sample, whatever the server says: the model was never fitted on call sound", async () => {
    const s = setup();
    expect((await s.run()).source).toBe("sample");
  });

  it("sends nothing when the recording is empty", async () => {
    const s = setup({ clip: new Blob([]) });
    await expect(s.run()).rejects.toThrow(liveWords.noSound);
    expect(s.fetchFn).not.toHaveBeenCalled();
  });

  it("sends nothing when the check is stopped while it records", async () => {
    const stop = new AbortController();
    const s = setup();
    s.record.mockImplementationOnce(async () => {
      stop.abort(new PlainError("The other person left the call."));
      return new Blob(["opus bytes"]);
    });
    await expect(s.run(stop.signal)).rejects.toThrow("The other person left the call.");
    expect(s.fetchFn).not.toHaveBeenCalled();
  });

  it("fails with a plain sentence when the server cannot be reached", async () => {
    const s = setup({ answer: () => Promise.reject(new TypeError("Failed to fetch")) });
    await expect(s.run()).rejects.toThrow(remoteWords.unreachable);
  });
});
