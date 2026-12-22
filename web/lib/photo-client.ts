import type { TestResult } from "@deepfake/contract";
import { STABILITY_THRESHOLDS } from "@deepfake/engine";

interface PendingJob {
  resolve: (value: { provider: "webgpu" | "wasm"; probability?: number; ms: number }) => void;
  reject: (err: Error) => void;
}

class PhotoWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingJob>();

  private ensureWorker(): Worker {
    if (typeof window === "undefined") {
      throw new Error("Photo worker can only run in the browser.");
    }
    if (!this.worker) {
      this.worker = new Worker(new URL("./photo.worker.ts", import.meta.url));
      this.worker.onmessage = (event: MessageEvent) => {
        const msg = event.data as
          | { id: number; ok: true; provider: "webgpu" | "wasm"; probability?: number; ms: number }
          | { id: number; ok: false; code: string; error: string };
        const job = this.pending.get(msg.id);
        if (!job) return;
        this.pending.delete(msg.id);
        if (msg.ok) {
          job.resolve({
            provider: msg.provider,
            probability: msg.probability,
            ms: msg.ms,
          });
        } else {
          const err = new Error(msg.error);
          (err as Error & { code?: string }).code = msg.code;
          job.reject(err);
        }
      };
      this.worker.onerror = (err) => {
        for (const job of this.pending.values()) {
          job.reject(new Error(err.message || "Photo worker failed."));
        }
        this.pending.clear();
      };
    }
    return this.worker;
  }

  private call(payload: Record<string, unknown>): Promise<{
    provider: "webgpu" | "wasm";
    probability?: number;
    ms: number;
  }> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ id, ...payload });
    });
  }

  async warmup(): Promise<{ provider: "webgpu" | "wasm"; ms: number }> {
    return this.call({ type: "warmup" });
  }

  async scorePhoto(blob: Blob): Promise<{
    result: TestResult;
    provider: "webgpu" | "wasm";
  }> {
    const res = await this.call({ type: "score_photo", blob });
    const probability = res.probability ?? 0.5;
    const sign: TestResult["sign"] =
      probability >= 0.8 ? "strong_fake" : probability >= 0.5 ? "weak_fake" : "none";

    return {
      provider: res.provider,
      result: {
        id: "photo",
        source: "real",
        status: "done",
        probability: Number(probability.toFixed(4)),
        sign,
        finding:
          sign === "strong_fake"
            ? "Strong signs of an AI-made image were found."
            : sign === "weak_fake"
              ? "Some signs of an AI-made image were found."
              : "No sign of an AI-made image was found.",
        ms: res.ms,
      },
    };
  }

  async scoreStability(
    blob: Blob,
    initialPhotoProbability: number,
  ): Promise<{
    result: TestResult;
    provider: "webgpu" | "wasm";
  }> {
    const res = await this.call({ type: "score_stability", blob });
    const probability = res.probability ?? 0.5;

    const signDropped =
      initialPhotoProbability > STABILITY_THRESHOLDS.highScoreMin &&
      probability < STABILITY_THRESHOLDS.dropBelow;

    if (signDropped) {
      return {
        provider: res.provider,
        result: {
          id: "stability",
          source: "real",
          status: "done",
          probability: Number(probability.toFixed(4)),
          sign: "not_useful",
          finding: "The sign disappeared after a small crop and re-save, so it is not reliable.",
          ms: res.ms,
        },
      };
    }

    const sign: TestResult["sign"] =
      probability >= 0.8 ? "strong_fake" : probability >= 0.6 ? "weak_fake" : "none";

    return {
      provider: res.provider,
      result: {
        id: "stability",
        source: "real",
        status: "done",
        probability: Number(probability.toFixed(4)),
        sign,
        finding:
          sign === "none"
            ? "No AI-made sign held after a small crop and re-save."
            : "The sign held after a small crop and re-save.",
        ms: res.ms,
      },
    };
  }
}

export const photoWorkerClient = new PhotoWorkerClient();
