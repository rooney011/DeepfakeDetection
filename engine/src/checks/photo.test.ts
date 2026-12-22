import type { Step, TestResult } from "@dfd/contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FaceSearch } from "../face/finder";
import type { PhotoModel } from "../photo/model";
import type { PreparedPhoto } from "../photo/prepare";
import { sha256Hex } from "../report";
import { checkPhoto } from "./photo";

// preparePhoto decodes with the browser's own codecs, so Node gets a ready-made one. Sharp, big, not compressed.
const prepared: PreparedPhoto = {
  width: 1200, height: 900, sharpness: 500, edgeWidth: 2, edgeDensity: 3, blockStrength: 0,
  input: new Float32Array(1), stabilityInput: new Float32Array(1),
};
vi.mock("../photo/prepare", () => ({ preparePhoto: vi.fn(async () => prepared) }));

const BASE = "https://example.trycloudflare.com";
const file = new Blob(["photo bytes"], { type: "image/jpeg" });

/** A photo model that gives the same score for every input. */
const model = (p: number) => ({ score: vi.fn(async (inputs: Float32Array[]) => inputs.map(() => p)) }) as unknown as PhotoModel;

const finder = (found: FaceSearch | Error) => ({
  find: vi.fn(async () => {
    if (found instanceof Error) throw found;
    return found;
  }),
});
const face: FaceSearch = { hasFace: true, faces: [{ x: 10, y: 10, w: 200, h: 240 }] };
const noFace: FaceSearch = { hasFace: false, faces: [] };

const faceResult: TestResult = {
  id: "face_swap", source: "real", status: "done", probability: 0.1, sign: "none", finding: "No sign of a face swap.", ms: 900,
};

function fakeFetch(body: unknown = faceResult) {
  const urls: string[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  return { fetch: fn as unknown as typeof fetch, fn, urls };
}

const closed = vi.fn();
beforeEach(() => {
  closed.mockClear();
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 1200, height: 900, close: closed })));
});
afterEach(() => vi.unstubAllGlobals());

const stepOf = (steps: Step[], test: string) => steps.find((s) => s.test === test);

describe("checkPhoto", () => {
  it("hashes the file as given and runs the photo tests on the phone", async () => {
    const report = await checkPhoto({ file, model: model(0.02), finder: finder(noFace) });
    expect(report.kind).toBe("photo");
    expect(report.sha256).toBe(await sha256Hex(file));
    expect(report.steps.map((s) => s.test)).toEqual(["quality", "photo"]);
    expect(report.answer).toBe("no_sign_found");
    expect(closed).toHaveBeenCalledTimes(1); // the decoded copy for the face search is freed
  });

  it("with a face and no consent, sends nothing and lists the face test as skipped", async () => {
    const f = fakeFetch();
    const report = await checkPhoto({
      file, model: model(0.02), finder: finder(face), server: { baseUrl: BASE, consent: false, fetch: f.fetch },
    });
    expect(f.fn).not.toHaveBeenCalled();
    expect(stepOf(report.steps, "face_swap")?.result.status).toBe("skipped");
    expect(report.answer).not.toBe("no_sign_found");
  });

  it("with a face and consent, runs the face-swap test on the server", async () => {
    const f = fakeFetch();
    const report = await checkPhoto({
      file, model: model(0.02), finder: finder(face), server: { baseUrl: BASE, consent: true, fetch: f.fetch },
    });
    expect(f.urls).toEqual([`${BASE}/check/face`]);
    expect(stepOf(report.steps, "face_swap")?.result).toMatchObject({ status: "done", probability: 0.1, source: "real" });
    expect(report.answer).toBe("no_sign_found");
  });

  it("without a face, makes no server call even with consent", async () => {
    const f = fakeFetch();
    const report = await checkPhoto({
      file, model: model(0.02), finder: finder(noFace), server: { baseUrl: BASE, consent: true, fetch: f.fetch },
    });
    expect(f.fn).not.toHaveBeenCalled();
    expect(stepOf(report.steps, "face_swap")).toBeUndefined();
    expect(report.answer).toBe("no_sign_found");
  });

  it("treats a long photo with no face found as maybe showing one", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 1080, height: 4000, close: closed })));
    const f = fakeFetch();
    const refused = await checkPhoto({ file, model: model(0.02), finder: finder(noFace), server: { baseUrl: BASE, consent: false, fetch: f.fetch } });
    expect(f.fn).not.toHaveBeenCalled();
    expect(stepOf(refused.steps, "face_swap")?.result.status).toBe("skipped");
    expect(refused.answer).toBe("inconclusive");
    const allowed = await checkPhoto({ file, model: model(0.02), finder: finder(noFace), server: { baseUrl: BASE, consent: true, fetch: f.fetch } });
    expect(f.fn).toHaveBeenCalledTimes(1);
    expect(stepOf(allowed.steps, "face_swap")?.result.status).toBe("done");
  });

  it("keeps a 3:1 photo with no face as having none", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 3000, height: 1000, close: closed })));
    const f = fakeFetch();
    const report = await checkPhoto({ file, model: model(0.02), finder: finder(noFace), server: { baseUrl: BASE, consent: true, fetch: f.fetch } });
    expect(f.fn).not.toHaveBeenCalled();
    expect(report.answer).toBe("no_sign_found");
  });

  it("without a finder, acts as if there is a face", async () => {
    const f = fakeFetch();
    const refused = await checkPhoto({ file, model: model(0.02), server: { baseUrl: BASE, consent: false, fetch: f.fetch } });
    expect(stepOf(refused.steps, "face_swap")?.result.status).toBe("skipped");
    expect(refused.answer).toBe("inconclusive");
    const allowed = await checkPhoto({ file, model: model(0.02), server: { baseUrl: BASE, consent: true, fetch: f.fetch } });
    expect(f.fn).toHaveBeenCalledTimes(1);
    expect(stepOf(allowed.steps, "face_swap")?.result.status).toBe("done");
  });

  it("without a finder or a server, cannot answer no sign found", async () => {
    const report = await checkPhoto({ file, model: model(0.02) });
    expect(stepOf(report.steps, "face_swap")?.result.status).toBe("skipped");
    expect(report.answer).toBe("inconclusive");
  });

  it("acts as if there is a face when the finder fails or the photo cannot be decoded for it", async () => {
    const f = fakeFetch();
    const failing = await checkPhoto({
      file, model: model(0.02), finder: finder(new Error("graph broke")), server: { baseUrl: BASE, consent: true, fetch: f.fetch },
    });
    expect(f.fn).toHaveBeenCalledTimes(1);
    expect(stepOf(failing.steps, "face_swap")?.result.status).toBe("done");

    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("cannot decode"))));
    const undecoded = await checkPhoto({ file, model: model(0.02), finder: finder(noFace) });
    expect(stepOf(undecoded.steps, "face_swap")?.result.status).toBe("skipped");
  });

  it("a server failure becomes a failed step, not a throw", async () => {
    const down = vi.fn(async () => Promise.reject(new TypeError("offline"))) as unknown as typeof fetch;
    const report = await checkPhoto({
      file, model: model(0.02), finder: finder(face), server: { baseUrl: BASE, consent: true, fetch: down },
    });
    expect(stepOf(report.steps, "face_swap")?.result.status).toBe("failed");
    expect(report.answer).toBe("inconclusive");
  });

  it("stops at a strong photo sign confirmed by stability, without calling the server", async () => {
    const f = fakeFetch();
    const report = await checkPhoto({
      file, model: model(0.97), finder: finder(face), server: { baseUrl: BASE, consent: true, fetch: f.fetch },
    });
    expect(report.steps.map((s) => s.test)).toEqual(["quality", "photo", "stability"]);
    expect(report.answer).toBe("likely_manipulated");
    expect(f.fn).not.toHaveBeenCalled();
  });

  it("passes id, createdAt and onStep through", async () => {
    const seen: [string, number][] = [];
    const report = await checkPhoto({
      file, model: model(0.02), finder: finder(noFace), id: "check-1", createdAt: "2026-12-22T10:00:00.000Z",
      onStep: (step, likelihood) => seen.push([step.test, likelihood]),
    });
    expect(report.id).toBe("check-1");
    expect(report.createdAt).toBe("2026-12-22T10:00:00.000Z");
    expect(seen.map(([t]) => t)).toEqual(["quality", "photo"]);
    expect(seen[1]?.[1]).toBeCloseTo(report.likelihood);
  });

  it("still returns a report when stopped before it starts, and runs no test", async () => {
    const stop = new AbortController();
    stop.abort();
    const m = model(0.02);
    const report = await checkPhoto({ file, model: m, finder: finder(noFace), signal: stop.signal });
    expect(report.answer).toBe("inconclusive");
    expect(m.score).not.toHaveBeenCalled();
  });

  it("passes the signal to the face search", async () => {
    const stop = new AbortController();
    const f = finder(noFace);
    await checkPhoto({ file, model: model(0.02), finder: f, signal: stop.signal });
    expect(f.find).toHaveBeenCalledWith(expect.anything(), stop.signal);
  });
});
