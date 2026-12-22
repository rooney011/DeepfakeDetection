// Runs the photo model off the main thread. WebGPU first, WASM if that fails (CLAUDE.md section 6).
// The model file is kept in the browser's cache for offline use, and replaced when the server has a new one
// (fetch-model.ts).

import * as ort from "onnxruntime-web";
import { fetchModel } from "./fetch-model";
import { INPUT_SIZE } from "./prepare";

export type WorkerRequest =
  | { type: "load"; modelUrl: string; wasmPaths?: string }
  | { type: "score"; id: number; inputs: Float32Array[] };

export type WorkerReply =
  | { type: "loaded"; backend: string; ms: number }
  | { type: "scores"; id: number; scores: number[] }
  | { type: "error"; id?: number; message: string };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (reply: WorkerReply) => void;
};

let session: ort.InferenceSession | null = null;

async function load(modelUrl: string, wasmPaths?: string): Promise<string> {
  if (wasmPaths) ort.env.wasm.wasmPaths = wasmPaths;
  const model = await fetchModel(modelUrl);
  let lastError: unknown;
  for (const backend of ["webgpu", "wasm"]) {
    if (backend === "webgpu" && !("gpu" in navigator)) continue;
    try {
      session = await ort.InferenceSession.create(model, { executionProviders: [backend] });
      return backend;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function score(input: Float32Array): Promise<number> {
  if (!session) throw new Error("The photo model is not loaded.");
  const name = session.inputNames[0] as string;
  const outputs = await session.run({ [name]: new ort.Tensor("float32", input, [1, 3, INPUT_SIZE, INPUT_SIZE]) });
  const z = (Object.values(outputs)[0]?.data as Float32Array)[0] as number;
  return 1 / (1 + Math.exp(-z));
}

scope.onmessage = async ({ data: msg }) => {
  try {
    if (msg.type === "load") {
      const t0 = performance.now();
      const backend = await load(msg.modelUrl, msg.wasmPaths);
      scope.postMessage({ type: "loaded", backend, ms: performance.now() - t0 });
    } else {
      const scores: number[] = [];
      for (const input of msg.inputs) scores.push(await score(input));
      scope.postMessage({ type: "scores", id: msg.id, scores });
    }
  } catch (error) {
    // The message alone: String(error) would start with "Error: ", and translate() would no longer know it.
    const message = error instanceof Error ? error.message : String(error);
    scope.postMessage({ type: "error", id: msg.type === "score" ? msg.id : undefined, message });
  }
};
