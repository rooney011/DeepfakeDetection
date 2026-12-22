// The photo model, loaded once in a Web Worker. Pavan's page calls PhotoModel.load once and reuses it.

import type { WorkerReply, WorkerRequest } from "./worker";

export interface PhotoModelOptions {
  /** Where the page serves models/photo_model_int8.onnx. */
  modelUrl: string;
  /** Where the page serves onnxruntime-web's .wasm and .mjs files, ending in "/". */
  wasmPaths?: string;
}

export class PhotoModel {
  private nextId = 0;
  private waiting = new Map<number, { resolve: (s: number[]) => void; reject: (e: Error) => void }>();

  private constructor(
    private readonly worker: Worker,
    /** "webgpu" or "wasm". */
    readonly backend: string,
    readonly loadMs: number,
  ) {
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (data.type === "loaded" || data.id === undefined) return;
      const job = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.type === "scores") job?.resolve(data.scores);
      else job?.reject(new Error(data.message));
    };
  }

  static load(options: PhotoModelOptions): Promise<PhotoModel> {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    return new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === "loaded") resolve(new PhotoModel(worker, data.backend, data.ms));
        else if (data.type === "error") reject(new Error(data.message));
      };
      worker.onerror = (e) => reject(new Error(e.message || "The photo model could not start."));
      const request: WorkerRequest = { type: "load", modelUrl: options.modelUrl, wasmPaths: options.wasmPaths };
      worker.postMessage(request);
    });
  }

  /** Chance of AI-made for each prepared input, already calibrated. */
  score(inputs: Float32Array[]): Promise<number[]> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      const request: WorkerRequest = { type: "score", id, inputs };
      this.worker.postMessage(request);
    });
  }

  close(): void {
    this.worker.terminate();
  }
}
