import type { Report, TestId, TestResult } from "@deepfake/contract";
import { runAgent, type Language } from "@deepfake/engine";
import { runOriginCheck } from "./origin-check";
import { photoWorkerClient } from "./photo-client";
import { runQualityCheck } from "./quality-check";
import { checkFaceOnServer } from "./server-client";
import { computeSha256 } from "./sha256";

export interface PhotoCheckOptions {
  language?: Language;
  hasFace?: boolean;
  consent?: boolean;
  /** Optional model server URL for the face_swap check when hasFace && consent. */
  serverUrl?: string;
  /** Set true to enable calling POST /check/face when hasFace && consent. */
  enableServerFaceCheck?: boolean;
  fetchImpl?: typeof fetch;
  /** Allows dev testing in sample mode if models/photo_model_int8.onnx is not present yet. */
  allowSampleFallback?: boolean;
}

export interface PhotoCheckOutcome {
  report: Report;
  provider?: "webgpu" | "wasm";
  modelMissing: boolean;
}

export async function runPhotoCheck(
  file: Blob,
  options: PhotoCheckOptions = {},
): Promise<PhotoCheckOutcome> {
  const sha256 = await computeSha256(file);
  let lastPhotoProb = 0.5;
  let provider: "webgpu" | "wasm" | undefined;
  let modelMissing = false;

  const availableTests: TestId[] = ["quality", "photo", "stability", "origin"];
  if (options.hasFace && options.consent && (options.enableServerFaceCheck || options.serverUrl)) {
    availableTests.push("face_swap");
  }

  const filename = file instanceof File ? file.name : "photo.jpg";

  const report = await runAgent({
    id: crypto.randomUUID(),
    kind: "photo",
    sha256,
    hasFace: options.hasFace,
    consent: options.consent,
    language: options.language ?? "en",
    availableTests,
    runTest: async (test): Promise<TestResult> => {
      if (test === "quality") {
        const { result } = await runQualityCheck(file);
        return result;
      }

      if (test === "origin") {
        return runOriginCheck(file);
      }

      if (test === "face_swap") {
        try {
          return await checkFaceOnServer(
            file,
            {
              baseUrl: options.serverUrl,
              consent: Boolean(options.consent),
              fetchImpl: options.fetchImpl,
            },
            filename,
          );
        } catch (err) {
          return {
            id: "face_swap",
            source: "real",
            status: "failed",
            probability: null,
            sign: "not_useful",
            finding: `Server face check unavailable: ${err instanceof Error ? err.message : String(err)}`,
            ms: 0,
          };
        }
      }

      if (test === "photo") {
        try {
          const scored = await photoWorkerClient.scorePhoto(file);
          provider = scored.provider;
          lastPhotoProb = scored.result.probability ?? 0.5;
          return scored.result;
        } catch (err) {
          const code = (err as Error & { code?: string }).code;
          if (code === "MODEL_NOT_FOUND") {
            modelMissing = true;
            if (options.allowSampleFallback) {
              return {
                id: "photo",
                source: "sample",
                status: "done",
                probability: null,
                sign: "not_useful",
                finding:
                  "Sample: photo_model_int8.onnx is not placed in models/ yet, so no model score was run.",
                ms: 1,
              };
            }
          }
          throw err;
        }
      }

      if (test === "stability") {
        try {
          const scored = await photoWorkerClient.scoreStability(file, lastPhotoProb);
          provider = scored.provider;
          return scored.result;
        } catch (err) {
          const code = (err as Error & { code?: string }).code;
          if (code === "MODEL_NOT_FOUND" && options.allowSampleFallback) {
            modelMissing = true;
            return {
              id: "stability",
              source: "sample",
              status: "done",
              probability: null,
              sign: "not_useful",
              finding: "Sample: Model file missing; stability test skipped.",
              ms: 1,
            };
          }
          throw err;
        }
      }

      throw new Error(`Unsupported local test: ${test}`);
    },
  });

  return { report, provider, modelMissing };
}
