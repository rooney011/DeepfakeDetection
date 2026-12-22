/// <reference lib="webworker" />

import * as ort from "onnxruntime-web";
import { sigmoid } from "@deepfake/engine";
import {
  decodeImageWithExif,
  prepareModelTensor,
  sameFormatBitmap,
  stabilityBitmap,
} from "./photo-preprocess";

const MODEL_CACHE_NAME = "deepfake-models-v1";
const MODEL_URL = "/models/photo_model_int8.onnx";

type WorkerRequest =
  | { id: number; type: "warmup" }
  | { id: number; type: "score_photo"; blob: Blob }
  | { id: number; type: "score_stability"; blob: Blob };

type WorkerResponse =
  | { id: number; ok: true; provider: "webgpu" | "wasm"; probability?: number; ms: number }
  | { id: number; ok: false; code: "MODEL_NOT_FOUND" | "INFERENCE_ERROR"; error: string };

let sessionPromise: Promise<{
  session: ort.InferenceSession;
  provider: "webgpu" | "wasm";
}> | null = null;

async function fetchModelBytes(): Promise<ArrayBuffer> {
  if (typeof caches !== "undefined") {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const cached = await cache.match(MODEL_URL);
    if (cached && cached.ok) {
      return cached.arrayBuffer();
    }
    const response = await fetch(MODEL_URL);
    if (!response.ok) {
      throw new Error(`MODEL_NOT_FOUND:${response.status}`);
    }
    await cache.put(MODEL_URL, response.clone());
    return response.arrayBuffer();
  }

  const response = await fetch(MODEL_URL);
  if (!response.ok) {
    throw new Error(`MODEL_NOT_FOUND:${response.status}`);
  }
  return response.arrayBuffer();
}

async function getSession(): Promise<{
  session: ort.InferenceSession;
  provider: "webgpu" | "wasm";
}> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      ort.env.wasm.wasmPaths = "/ort/";
      if (!self.crossOriginIsolated) {
        ort.env.wasm.numThreads = 1;
      }

      const modelBytes = await fetchModelBytes();

      try {
        const session = await ort.InferenceSession.create(modelBytes, {
          executionProviders: ["webgpu"],
        });
        return { session, provider: "webgpu" as const };
      } catch {
        const session = await ort.InferenceSession.create(modelBytes, {
          executionProviders: ["wasm"],
        });
        return { session, provider: "wasm" as const };
      }
    })().catch((err) => {
      sessionPromise = null;
      throw err;
    });
  }

  return sessionPromise;
}

async function runTensorScore(tensorData: Float32Array): Promise<{
  probability: number;
  provider: "webgpu" | "wasm";
}> {
  const { session, provider } = await getSession();
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const inputTensor = new ort.Tensor("float32", tensorData, [1, 3, 384, 384]);

  const outputs = await session.run({ [inputName]: inputTensor });
  const rawOutput = outputs[outputName];
  const z = Number(rawOutput.data[0]);
  return {
    probability: sigmoid(z),
    provider,
  };
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  const start = performance.now();

  try {
    if (req.type === "warmup") {
      const { provider } = await getSession();
      const resp: WorkerResponse = {
        id: req.id,
        ok: true,
        provider,
        ms: Math.round(performance.now() - start),
      };
      self.postMessage(resp);
      return;
    }

    const decoded = await decodeImageWithExif(req.blob);
    let sameFormatted: ImageBitmap | null = null;
    let stabilityImg: ImageBitmap | null = null;

    try {
      sameFormatted = await sameFormatBitmap(decoded);

      if (req.type === "score_photo") {
        const tensor = prepareModelTensor(sameFormatted);
        const { probability, provider } = await runTensorScore(tensor);
        const resp: WorkerResponse = {
          id: req.id,
          ok: true,
          provider,
          probability,
          ms: Math.round(performance.now() - start),
        };
        self.postMessage(resp);
        return;
      }

      stabilityImg = await stabilityBitmap(sameFormatted);
      const tensor = prepareModelTensor(stabilityImg);
      const { probability, provider } = await runTensorScore(tensor);
      const resp: WorkerResponse = {
        id: req.id,
        ok: true,
        provider,
        probability,
        ms: Math.round(performance.now() - start),
      };
      self.postMessage(resp);
    } finally {
      decoded.close();
      sameFormatted?.close();
      stabilityImg?.close();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const code = message.startsWith("MODEL_NOT_FOUND:")
      ? "MODEL_NOT_FOUND"
      : "INFERENCE_ERROR";
    const resp: WorkerResponse = {
      id: req.id,
      ok: false,
      code,
      error: message,
    };
    self.postMessage(resp);
  }
};
