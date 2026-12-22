import { describe, expect, it, vi } from "vitest";
import type { TestResult } from "@deepfake/contract";
import { parseCallerNumberFromHash } from "./caller-fragment";
import { runVideoCheck } from "./run-video-check";
import { runVoiceCheck } from "./run-voice-check";
import {
  checkFaceOnServer,
  checkVoiceOnServer,
  getServerWsUrl,
  MAX_SERVER_UPLOAD_BYTES,
} from "./server-client";

describe("server client and consent checks", () => {
  it("converts http/https server URLs to ws/wss room URLs", () => {
    expect(getServerWsUrl("room1", "http://localhost:8000")).toBe(
      "ws://localhost:8000/room/room1",
    );
    expect(getServerWsUrl("abc 123", "https://demo.trycloudflare.com/")).toBe(
      "wss://demo.trycloudflare.com/room/abc%20123",
    );
  });

  it("refuses server calls without consent and never calls fetch", async () => {
    const fetchSpy = vi.fn();
    const blob = new Blob(["audio-bytes"], { type: "audio/wav" });

    await expect(
      checkVoiceOnServer(blob, {
        baseUrl: "http://localhost:8000",
        consent: false,
        fetchImpl: fetchSpy as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/consent/i);

    await expect(
      checkFaceOnServer(blob, {
        baseUrl: "http://localhost:8000",
        consent: false,
        fetchImpl: fetchSpy as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/consent/i);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects files over 25 MB client-side before uploading", async () => {
    const fetchSpy = vi.fn();
    const fakeBigBlob = {
      size: MAX_SERVER_UPLOAD_BYTES + 1,
    } as Blob;

    await expect(
      checkVoiceOnServer(fakeBigBlob, {
        baseUrl: "http://localhost:8000",
        consent: true,
        fetchImpl: fetchSpy as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/25 MB/i);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("runVoiceCheck returns inconclusive without uploading when consent is false", async () => {
    const fetchSpy = vi.fn();
    const report = await runVoiceCheck(new Blob(["abc"]), {
      consent: false,
      serverUrl: "http://localhost:8000",
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });

    expect(report.kind).toBe("voice");
    expect(report.answer).toBe("inconclusive");
    expect(report.steps).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("runVoiceCheck sends consent=true and produces a Report", async () => {
    const serverResult: TestResult = {
      id: "voice",
      source: "real",
      status: "done",
      probability: 0.04,
      sign: "none",
      finding: "No sign of an AI-generated voice was found.",
      ms: 2100,
    };

    const fetchSpy = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body as FormData;
      expect(body.get("consent")).toBe("true");
      return new Response(JSON.stringify(serverResult), { status: 200 });
    });

    const report = await runVoiceCheck(new Blob(["wav-bytes"]), {
      consent: true,
      serverUrl: "http://localhost:8000",
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });

    expect(report.kind).toBe("voice");
    expect(report.answer).toBe("no_sign_found");
    expect(report.likelihood).toBeCloseTo(0.04, 3);
  });

  it("runVideoCheck scores face_swap and voice separately from POST /check/video", async () => {
    const results: TestResult[] = [
      {
        id: "face_swap",
        source: "real",
        status: "done",
        probability: 0.2,
        sign: "none",
        finding: "No strong face-swap sign was seen.",
        ms: 600,
      },
      {
        id: "voice",
        source: "real",
        status: "done",
        probability: 0.92,
        sign: "strong_fake",
        finding: "Strong signs of an AI-generated voice were found.",
        ms: 1900,
      },
    ];

    const fetchSpy = vi.fn(async () => {
      return new Response(JSON.stringify(results), { status: 200 });
    });

    const report = await runVideoCheck(new Blob(["mp4-bytes"]), {
      consent: true,
      serverUrl: "http://localhost:8000",
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });

    expect(report.kind).toBe("video");
    expect(report.steps.map((s) => s.test).sort()).toEqual(["face_swap", "voice"]);
    expect(report.likelihood).toBeGreaterThan(0.8);
  });

  it("parses caller number strictly from URL hash fragment", () => {
    expect(parseCallerNumberFromHash("#n=%2B911600123456")).toBe("+911600123456");
    expect(parseCallerNumberFromHash("")).toBe("");
  });
});
