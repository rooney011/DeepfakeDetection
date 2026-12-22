import { readFileSync } from "node:fs";
import type { TestResult } from "@dfd/contract";
import { describe, expect, it, vi } from "vitest";
import { runAgent } from "../agent";
import { PlainError } from "../errors";
import { UPLOAD } from "../thresholds";
import { remoteWords, serverHealth, serverRunners, toTestResult, videoRunners } from "./client";

const BASE = "https://example.trycloudflare.com/";
const file = new Blob(["media bytes"], { type: "audio/wav" });

const result = (extra: Partial<TestResult> = {}): TestResult => ({
  id: "voice", source: "real", status: "done", probability: 0.2, sign: "none", finding: "No sign.", ms: 120, ...extra,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fake fetch that answers every call with the given responses in order, and records each call. */
function fakeFetch(...responses: (Response | (() => Promise<Response>))[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    if (!next) throw new Error("no response set");
    return typeof next === "function" ? next() : next.clone();
  });
  return { fetch: fn as unknown as typeof fetch, fn, calls };
}

describe("consent", () => {
  it("never calls fetch without consent, for photos, voice notes and videos", async () => {
    const f = fakeFetch(json(result()));
    const options = { baseUrl: BASE, file, consent: false, fetch: f.fetch };
    const photoAndVoice = serverRunners(options);
    const video = videoRunners(options);
    for (const run of [photoAndVoice.face_swap, photoAndVoice.voice, video.face_swap, video.voice]) {
      await expect(run()).rejects.toThrow(remoteWords.noConsent);
    }
    expect(f.fn).not.toHaveBeenCalled();
  });

  it("never calls fetch when the agent runs without consent", async () => {
    const f = fakeFetch(json(result()));
    const report = await runAgent({
      kind: "voice", consent: false, hasFace: false, sha256: null,
      runners: serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch }),
    });
    expect(f.fn).not.toHaveBeenCalled();
    expect(report.steps.find((s) => s.test === "voice")?.result.status).toBe("skipped");
  });
});

describe("serverRunners", () => {
  it("posts the file and consent=true to /check/face", async () => {
    const f = fakeFetch(json(result({ id: "face_swap", sign: "weak_fake", probability: 0.7 })));
    const r = await serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch }).face_swap();
    expect(r).toEqual(result({ id: "face_swap", sign: "weak_fake", probability: 0.7 }));
    expect(f.calls).toHaveLength(1);
    const { url, init } = f.calls[0]!;
    expect(url).toBe("https://example.trycloudflare.com/check/face");
    expect(init.method).toBe("POST");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const form = init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect([...form.keys()].sort()).toEqual(["consent", "file"]);
    expect(form.get("consent")).toBe("true");
    const sent = form.get("file") as File;
    expect(await sent.text()).toBe("media bytes");
    expect(sent.name).toBe("media"); // the user's own file name is not sent
  });

  it("posts to /check/voice and keeps a sample mark from the server", async () => {
    const f = fakeFetch(json(result({ source: "sample" })));
    const r = await serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch }).voice();
    expect(f.calls[0]!.url).toBe("https://example.trycloudflare.com/check/voice");
    expect(r.source).toBe("sample");
  });

  it("drops fields that are not part of the result", async () => {
    const f = fakeFetch(json({ ...result(), extra: "x" }));
    const r = await serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch }).voice();
    expect(r).toEqual(result());
  });

  it("gives the agent a real server step when the user agreed", async () => {
    const f = fakeFetch(json(result({ probability: 0.03 })));
    const report = await runAgent({
      kind: "voice", consent: true, hasFace: false, sha256: null,
      runners: serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch }),
    });
    expect(f.fn).toHaveBeenCalledTimes(1);
    const step = report.steps.find((s) => s.test === "voice");
    expect(step?.result).toMatchObject({ status: "done", probability: 0.03 });
  });
});

describe("videoRunners", () => {
  const face = result({ id: "face_swap", probability: 0.4, sign: "none" });
  const voice = result({ id: "voice", probability: 0.95, sign: "strong_fake" });

  it("makes one request to /check/video and serves both tests from it", async () => {
    const f = fakeFetch(json([face, voice]));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch });
    const [a, b] = await Promise.all([runners.voice(), runners.face_swap()]);
    expect(await runners.voice()).toEqual(voice);
    expect(a).toEqual(voice);
    expect(b).toEqual(face);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]!.url).toBe("https://example.trycloudflare.com/check/video");
    expect((f.calls[0]!.init.body as FormData).get("consent")).toBe("true");
  });

  it("finds each test by its id, not by its place in the list", async () => {
    const f = fakeFetch(json([voice, face]));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch });
    expect(await runners.face_swap()).toEqual(face);
  });

  it("fails both tests after one failed request", async () => {
    const tooLong = "This video is 40 seconds long. Please send one of 20 seconds or less.";
    const f = fakeFetch(json({ detail: tooLong }, 400));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch });
    await expect(runners.face_swap()).rejects.toThrow(new PlainError(tooLong));
    await expect(runners.voice()).rejects.toThrow(new PlainError(tooLong));
    expect(f.calls).toHaveLength(1);
  });

  it("sends again after a failed request, when the same runners are used for another try", async () => {
    const f = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")), json([face, voice]));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch });
    // First try: the server is down. Both tests fail from one request, in turn as the agent runs them.
    await expect(runners.face_swap()).rejects.toThrow(remoteWords.unreachable);
    await expect(runners.voice()).rejects.toThrow(remoteWords.unreachable);
    expect(f.calls).toHaveLength(1);
    // Second try on the same runners: the server is back.
    expect(await runners.face_swap()).toEqual(face);
    expect(await runners.voice()).toEqual(voice);
    expect(f.calls).toHaveLength(2);
    // A good answer is kept: asking again sends nothing.
    expect(await runners.voice()).toEqual(voice);
    expect(f.calls).toHaveLength(2);
  });

  it("shares one request between the two tests of one run, through the agent, and retries on the next run", async () => {
    const f = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")), json([face, voice]));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch });
    const run = () => runAgent({ kind: "video", consent: true, hasFace: true, sha256: null, runners });
    const first = await run();
    for (const test of ["face_swap", "voice"] as const) {
      expect(first.steps.find((s) => s.test === test)?.result).toMatchObject({ status: "failed", finding: remoteWords.unreachable });
    }
    expect(f.calls).toHaveLength(1);
    const second = await run();
    expect(second.steps.find((s) => s.test === "voice")?.result).toMatchObject({ status: "done", probability: 0.95 });
    // A strong voice sign needs no second test (team decision, 23 Dec), so the agent stops before the face test.
    expect(second.answer).toBe("likely_manipulated");
    expect(second.steps.find((s) => s.test === "face_swap")).toBeUndefined();
    expect(f.calls).toHaveLength(2);
  });

  it("shares one request when both tests ask at the same time, even when it fails", async () => {
    const f = fakeFetch(json({ detail: "Could not read this video." }, 400), json([face, voice]));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch });
    const both = await Promise.allSettled([runners.face_swap(), runners.voice()]);
    expect(both.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(f.calls).toHaveLength(1);
    expect(await Promise.all([runners.face_swap(), runners.voice()])).toEqual([face, voice]);
    expect(f.calls).toHaveLength(2);
  });

  it("throws when the answer is not a list or a test is missing", async () => {
    const notList = videoRunners({ baseUrl: BASE, file, consent: true, fetch: fakeFetch(json(face)).fetch });
    await expect(notList.face_swap()).rejects.toThrow(remoteWords.unreadable);
    const missing = videoRunners({ baseUrl: BASE, file, consent: true, fetch: fakeFetch(json([face])).fetch });
    await expect(missing.voice()).rejects.toThrow(remoteWords.unreadable);
  });
});

describe("errors", () => {
  const voiceWith = (f: ReturnType<typeof fakeFetch>, timeoutMs?: number) =>
    serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch, timeoutMs }).voice();

  it("passes on the server's plain message for a refused request", async () => {
    for (const detail of [
      "The voice test is not ready yet (loading). Try again in a minute.",
      "The file is larger than 25 MB.",
      "This photo is too large. Please send a smaller copy.",
      "Media is sent to our server only after you agree. Nothing was checked.",
    ]) {
      await expect(voiceWith(fakeFetch(json({ detail }, 400)))).rejects.toThrow(new PlainError(detail));
    }
  });

  it("uses a plain message with the status when there is no plain detail", async () => {
    const validation = fakeFetch(json({ detail: [{ loc: ["body", "file"], msg: "Field required" }] }, 422));
    await expect(voiceWith(validation)).rejects.toThrow(new PlainError(remoteWords.httpError(422)));
    const html = fakeFetch(new Response("<html>Bad gateway</html>", { status: 502 }));
    await expect(voiceWith(html)).rejects.toThrow(new PlainError(remoteWords.httpError(502)));
  });

  it("does not pass on a detail that is not one of our translated sentences, but keeps it as the cause", async () => {
    for (const detail of ["Not Found", "A sentence the server added and nobody translated yet."]) {
      const error = await voiceWith(fakeFetch(json({ detail }, 404))).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(PlainError);
      expect((error as Error).message).toBe(remoteWords.httpError(404));
      expect((error as Error).cause).toBe(detail);
    }
  });

  it("throws a PlainError for every sentence of its own, so the report shows it", async () => {
    const thrown = await Promise.all([
      serverRunners({ baseUrl: BASE, file, consent: false, fetch: fakeFetch(json(result())).fetch }).voice(),
      serverRunners({ baseUrl: "", file, consent: true, fetch: fakeFetch(json(result())).fetch }).voice(),
      voiceWith(fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")))),
      voiceWith(fakeFetch(() => new Promise<Response>(() => undefined)), 20),
      voiceWith(fakeFetch(new Response("not json", { status: 200 }))),
      voiceWith(fakeFetch(json({ ...result(), sign: "fake" }))),
      videoRunners({ baseUrl: BASE, file, consent: true, fetch: fakeFetch(json(result())).fetch }).voice(),
    ].map((p) => p.then(() => null, (e: unknown) => e)));
    expect(thrown.map((e) => (e as Error).message)).toEqual([
      remoteWords.noConsent, remoteWords.noAddress, remoteWords.unreachable, remoteWords.timeout,
      remoteWords.unreadable, remoteWords.unreadable, remoteWords.unreadable,
    ]);
    for (const e of thrown) expect(e).toBeInstanceOf(PlainError);
  });

  it("gives the agent's failed step the plain sentence as its finding", async () => {
    const report = await runAgent({
      kind: "voice", consent: true, hasFace: false, sha256: null,
      runners: serverRunners({ baseUrl: BASE, file, consent: true, fetch: fakeFetch(json({ detail: "The file is empty." }, 400)).fetch }),
    });
    expect(report.steps.find((s) => s.test === "voice")?.result).toMatchObject({ status: "failed", finding: "The file is empty." });
  });

  it("throws when the answer is not JSON", async () => {
    await expect(voiceWith(fakeFetch(new Response("not json", { status: 200 })))).rejects.toThrow(remoteWords.unreadable);
  });

  it("throws when the network fails", async () => {
    const f = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    await expect(voiceWith(f)).rejects.toThrow(remoteWords.unreachable);
  });

  it("throws on timeout and stops the upload", async () => {
    let signal: AbortSignal | undefined;
    const hang = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    });
    const run = serverRunners({ baseUrl: BASE, file, consent: true, fetch: hang as unknown as typeof fetch, timeoutMs: 20 }).voice();
    await expect(run).rejects.toThrow(remoteWords.timeout);
    expect(signal?.aborted).toBe(true);
  });

  it("throws on timeout even when fetch ignores the abort", async () => {
    const f = fakeFetch(() => new Promise<Response>(() => undefined));
    await expect(voiceWith(f, 20)).rejects.toThrow(remoteWords.timeout);
  });

  it("throws on timeout while the body is still arriving", async () => {
    const slowBody = new Response(new ReadableStream({ start: () => undefined }), { status: 200 });
    await expect(voiceWith(fakeFetch(() => Promise.resolve(slowBody)), 20)).rejects.toThrow(remoteWords.timeout);
  });

  it("throws when no server address is set, without calling fetch", async () => {
    const f = fakeFetch(json(result()));
    await expect(serverRunners({ baseUrl: "  ", file, consent: true, fetch: f.fetch }).voice()).rejects.toThrow(remoteWords.noAddress);
    expect(f.fn).not.toHaveBeenCalled();
  });
});

describe("file size", () => {
  const TOO_LARGE = "The file is larger than 25 MB."; // the server's own sentence, already translated
  const big = new Blob([new Uint8Array(26 * 1024 * 1024)]);

  it("refuses a file over 25 MB before sending it, with the server's sentence", async () => {
    const f = fakeFetch(json(result()));
    const options = { baseUrl: BASE, file: big, consent: true, fetch: f.fetch };
    const photoAndVoice = serverRunners(options);
    const video = videoRunners(options);
    for (const run of [photoAndVoice.face_swap, photoAndVoice.voice, video.face_swap, video.voice]) {
      await expect(run()).rejects.toThrow(new PlainError(TOO_LARGE));
    }
    expect(f.fn).not.toHaveBeenCalled();
  });

  it("sends a file of exactly 25 MB", async () => {
    const f = fakeFetch(json(result()));
    const exact = new Blob([new Uint8Array(UPLOAD.maxBytes)]);
    await serverRunners({ baseUrl: BASE, file: exact, consent: true, fetch: f.fetch }).voice();
    expect(f.fn).toHaveBeenCalledTimes(1);
  });

  it("gives the agent's failed step the sentence as its finding", async () => {
    const f = fakeFetch(json(result()));
    const report = await runAgent({
      kind: "voice", consent: true, hasFace: false, sha256: null,
      runners: serverRunners({ baseUrl: BASE, file: big, consent: true, fetch: f.fetch }),
    });
    expect(report.steps.find((s) => s.test === "voice")?.result).toMatchObject({ status: "failed", finding: TOO_LARGE });
    expect(f.fn).not.toHaveBeenCalled();
  });
});

describe("stop", () => {
  /** A fetch that never answers, and fails once its signal is aborted, like the browser's. */
  function hangingFetch() {
    const signals: AbortSignal[] = [];
    const fn = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const signal = init?.signal ?? undefined;
      if (signal) signals.push(signal);
      return new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    });
    return { fetch: fn as unknown as typeof fetch, fn, signals };
  }

  it("cancels the upload when the runner's signal is aborted", async () => {
    for (const test of ["face_swap", "voice"] as const) {
      const f = hangingFetch();
      const stop = new AbortController();
      const run = serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch })[test](stop.signal);
      await vi.waitFor(() => expect(f.fn).toHaveBeenCalledTimes(1));
      expect(f.signals[0]!.aborted).toBe(false);
      const reason = new Error("stopped");
      stop.abort(reason);
      await expect(run).rejects.toBe(reason);
      expect(f.signals[0]!.aborted).toBe(true);
    }
  });

  it("sends nothing when the signal is aborted before the start", async () => {
    const f = hangingFetch();
    const stop = new AbortController();
    stop.abort();
    const options = { baseUrl: BASE, file, consent: true, fetch: f.fetch };
    const photoAndVoice = serverRunners(options);
    const video = videoRunners(options);
    for (const run of [photoAndVoice.face_swap, photoAndVoice.voice, video.face_swap, video.voice]) {
      await expect(run(stop.signal)).rejects.toBe(stop.signal.reason);
    }
    expect(f.fn).not.toHaveBeenCalled();
  });

  it("cancels the upload when the user presses Stop during the agent's face test", async () => {
    const f = hangingFetch();
    const stop = new AbortController();
    const running = runAgent({
      kind: "photo", consent: true, hasFace: true, sha256: null, signal: stop.signal,
      runners: serverRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch }),
    });
    await vi.waitFor(() => expect(f.fn).toHaveBeenCalledTimes(1));
    stop.abort();
    const report = await running;
    expect(report.steps.find((s) => s.test === "face_swap")?.result.status).toBe("failed");
    expect(f.signals[0]!.aborted).toBe(true);
  });

  it("stops listening once the answer is in", async () => {
    const stop = new AbortController();
    const listening = vi.spyOn(stop.signal, "removeEventListener");
    await serverRunners({ baseUrl: BASE, file, consent: true, fetch: fakeFetch(json(result())).fetch }).voice(stop.signal);
    expect(listening).toHaveBeenCalledWith("abort", expect.any(Function));
  });

  it("cancels a video's shared request when either test is stopped, and sends a new one next time", async () => {
    const face = result({ id: "face_swap", probability: 0.4, sign: "none" });
    const voice = result({ id: "voice", probability: 0.95, sign: "strong_fake" });
    const hang = hangingFetch();
    let call = 0;
    const fn = vi.fn((input: RequestInfo | URL, init?: RequestInit) => (++call === 1 ? hang.fetch(input, init) : Promise.resolve(json([face, voice]))));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: fn as unknown as typeof fetch });
    const stop = new AbortController();
    const first = runners.face_swap(stop.signal);
    await vi.waitFor(() => expect(fn).toHaveBeenCalledTimes(1));
    stop.abort();
    await expect(first).rejects.toBe(stop.signal.reason);
    expect(hang.signals[0]!.aborted).toBe(true);
    // The other test had not taken the cancelled request yet: it still gets a new one, not the cancelled answer.
    expect(await runners.voice()).toEqual(voice);
    expect(await runners.face_swap()).toEqual(face);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("keeps a video's good answer when a test is stopped after it came", async () => {
    const face = result({ id: "face_swap", probability: 0.4, sign: "none" });
    const voice = result({ id: "voice", probability: 0.95, sign: "strong_fake" });
    const f = fakeFetch(json([face, voice]));
    const runners = videoRunners({ baseUrl: BASE, file, consent: true, fetch: f.fetch });
    const stop = new AbortController();
    expect(await runners.face_swap(stop.signal)).toEqual(face);
    stop.abort();
    expect(await runners.voice()).toEqual(voice);
    expect(await runners.face_swap()).toEqual(face);
    expect(f.calls).toHaveLength(1);
  });
});

describe("toTestResult", () => {
  const bad = (value: unknown, expected: TestResult["id"] = "voice") => expect(() => toTestResult(value, expected)).toThrow(remoteWords.unreadable);

  it("accepts a probability of null, 0 or 1", () => {
    for (const probability of [null, 0, 1]) expect(toTestResult(result({ probability }), "voice").probability).toBe(probability);
  });

  it("fills source and status when the server leaves them out", () => {
    const { source: _s, status: _t, ...rest } = result();
    expect(toTestResult(rest, "voice")).toEqual(result());
  });

  it("rejects a probability outside 0 to 1, missing or not a number", () => {
    for (const probability of [-0.01, 1.01, Number.NaN, "0.5", undefined]) bad({ ...result(), probability });
  });

  it("rejects an unknown or unexpected id, and an unknown sign", () => {
    bad(result({ id: "made_up" as TestResult["id"] }));
    bad(result({ id: "voice" }), "face_swap");
    bad(result({ sign: "fake" as TestResult["sign"] }));
    bad({ ...result(), sign: undefined });
  });

  it("rejects a bad source, status, finding or time", () => {
    bad({ ...result(), source: "guess" });
    bad({ ...result(), status: "ok" });
    bad({ ...result(), finding: 3 });
    bad({ ...result(), ms: -1 });
    bad(null);
    bad([result()]);
  });
});

describe("serverHealth", () => {
  const ready = { models: { voice: "ready", face: "loading" }, busy: false };

  it("returns the /health answer", async () => {
    const f = fakeFetch(json(ready));
    expect(await serverHealth(BASE, f.fetch)).toEqual(ready);
    expect(f.calls[0]!.url).toBe("https://example.trycloudflare.com/health");
    expect(f.calls[0]!.init.method).toBe("GET");
  });

  it("returns null when the server fails, answers badly, or is too slow", async () => {
    expect(await serverHealth(BASE, fakeFetch(json({ detail: "x" }, 500)).fetch)).toBeNull();
    expect(await serverHealth(BASE, fakeFetch(json({ ok: true })).fetch)).toBeNull();
    expect(await serverHealth(BASE, fakeFetch(new Response("down")).fetch)).toBeNull();
    expect(await serverHealth(BASE, fakeFetch(() => Promise.reject(new TypeError("offline"))).fetch)).toBeNull();
    expect(await serverHealth(BASE, fakeFetch(() => new Promise<Response>(() => undefined)).fetch, 20)).toBeNull();
    expect(await serverHealth("", fakeFetch(json(ready)).fetch)).toBeNull();
  });
});

describe("browser only", () => {
  it("uses no Node modules, so it runs in the browser", () => {
    const source = readFileSync(new URL("./client.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/from "node:|require\(/);
  });
});
