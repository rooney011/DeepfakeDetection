import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoModel, pageAddress } from "./model";
import type { WorkerReply, WorkerRequest } from "./worker";

/** Stands in for the browser's Worker: records what the page sends and lets the test answer. */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((e: { data: WorkerReply }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  posted: WorkerRequest[] = [];
  terminate = vi.fn();
  constructor(readonly url: URL) {
    FakeWorker.made.push(this);
  }
  postMessage(request: WorkerRequest) {
    this.posted.push(request);
  }
  reply(data: WorkerReply) {
    this.onmessage?.({ data });
  }
  crash(message = "") {
    this.onerror?.({ message });
  }
}

const options = { modelUrl: "/models/photo_model_int8.onnx", wasmPaths: "/ort/" };
const input = new Float32Array(3);

async function loaded(): Promise<{ model: PhotoModel; worker: FakeWorker }> {
  const loading = PhotoModel.load(options);
  const worker = FakeWorker.made.at(-1)!;
  worker.reply({ type: "loaded", backend: "wasm", ms: 12 });
  return { model: await loading, worker };
}

/** The id of the last score request the worker got. */
const lastId = (worker: FakeWorker) => {
  const request = worker.posted.at(-1);
  if (request?.type !== "score") throw new Error("no score request");
  return request.id;
};

beforeEach(() => {
  FakeWorker.made = [];
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => vi.unstubAllGlobals());

describe("pageAddress", () => {
  const page = "https://x.test/app/photo";

  it("makes a path relative to the page full, so the worker fetches the same file", () => {
    expect(pageAddress("models/photo_model_int8.onnx", page)).toBe("https://x.test/app/models/photo_model_int8.onnx");
    expect(pageAddress("./models/photo_model_int8.onnx", page)).toBe("https://x.test/app/models/photo_model_int8.onnx");
    expect(pageAddress("../models/photo_model_int8.onnx", page)).toBe("https://x.test/models/photo_model_int8.onnx");
  });

  it("keeps absolute paths and full addresses pointing where they did", () => {
    expect(pageAddress("/models/photo_model_int8.onnx", page)).toBe("https://x.test/models/photo_model_int8.onnx");
    expect(pageAddress("https://cdn.test/m/photo_model_int8.onnx", page)).toBe("https://cdn.test/m/photo_model_int8.onnx");
  });

  it("keeps a folder's trailing '/'", () => {
    expect(pageAddress("ort/", page)).toBe("https://x.test/app/ort/");
    expect(pageAddress("/ort/", page)).toBe("https://x.test/ort/");
  });

  it("leaves the address alone outside a browser", () => {
    expect(pageAddress("models/photo_model_int8.onnx", undefined)).toBe("models/photo_model_int8.onnx");
  });
});

describe("PhotoModel", () => {
  it("sends the worker full addresses, resolved against the page", async () => {
    vi.stubGlobal("location", { href: "https://x.test/app/photo" });
    void PhotoModel.load({ modelUrl: "models/photo_model_int8.onnx", wasmPaths: "ort/" });
    expect(FakeWorker.made.at(-1)!.posted[0]).toEqual({
      type: "load",
      modelUrl: "https://x.test/app/models/photo_model_int8.onnx",
      wasmPaths: "https://x.test/app/ort/",
    });
    void PhotoModel.load({ modelUrl: "/models/photo_model_int8.onnx" });
    expect(FakeWorker.made.at(-1)!.posted[0]).toEqual({ type: "load", modelUrl: "https://x.test/models/photo_model_int8.onnx", wasmPaths: undefined });
  });

  it("loads, then scores through the worker", async () => {
    const { model, worker } = await loaded();
    expect(worker.posted[0]).toEqual({ type: "load", ...options });
    expect(model.backend).toBe("wasm");
    const scoring = model.score([input, input]);
    worker.reply({ type: "scores", id: lastId(worker), scores: [0.2, 0.3] });
    expect(await scoring).toEqual([0.2, 0.3]);
  });

  it("passes on the worker's error for one score", async () => {
    const { model, worker } = await loaded();
    const scoring = model.score([input]);
    worker.reply({ type: "error", id: lastId(worker), message: "The photo model is not loaded." });
    await expect(scoring).rejects.toThrow("The photo model is not loaded.");
  });

  it("fails every waiting score when it is closed, and every later one at once", async () => {
    const { model, worker } = await loaded();
    const first = model.score([input]);
    const second = model.score([input]);
    model.close();
    await expect(first).rejects.toThrow("The photo model is not loaded.");
    await expect(second).rejects.toThrow("The photo model is not loaded.");
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    const sent = worker.posted.length;
    await expect(model.score([input])).rejects.toThrow("The photo model is not loaded.");
    expect(worker.posted).toHaveLength(sent);
  });

  it("fails every waiting score when the worker has an error it did not catch", async () => {
    const { model, worker } = await loaded();
    const first = model.score([input]);
    const second = model.score([input]);
    worker.crash("Uncaught RangeError: out of memory");
    await expect(first).rejects.toThrow("Uncaught RangeError: out of memory");
    await expect(second).rejects.toThrow("Uncaught RangeError: out of memory");

    // An error with no message still gives a sentence. A late answer for a failed job changes nothing.
    const third = model.score([input]);
    const id = lastId(worker);
    worker.crash();
    await expect(third).rejects.toThrow("The photo model is not loaded.");
    worker.reply({ type: "scores", id, scores: [0.9] });

    // The worker may still be alive: a new score works.
    const fourth = model.score([input]);
    worker.reply({ type: "scores", id: lastId(worker), scores: [0.4] });
    expect(await fourth).toEqual([0.4]);
  });

  it("stops the worker when the model cannot load", async () => {
    const replied = PhotoModel.load(options);
    const a = FakeWorker.made.at(-1)!;
    a.reply({ type: "error", message: "Could not load the photo model (404)." });
    await expect(replied).rejects.toThrow("Could not load the photo model (404).");
    expect(a.terminate).toHaveBeenCalledTimes(1);

    const crashed = PhotoModel.load(options);
    const b = FakeWorker.made.at(-1)!;
    b.crash();
    await expect(crashed).rejects.toThrow("The photo model could not start.");
    expect(b.terminate).toHaveBeenCalledTimes(1);
  });

  it("does not stop the worker after a good load", async () => {
    const { worker } = await loaded();
    expect(worker.terminate).not.toHaveBeenCalled();
  });
});
