import type { Report, TestId, TestResult } from "@deepfake/contract";
import { PRIOR_LIKELIHOOD, runAgent, type Language } from "@deepfake/engine";
import { checkVideoOnServer } from "./server-client";
import { computeSha256 } from "./sha256";

export interface VideoCheckOptions {
  consent: boolean;
  serverUrl?: string;
  language?: Language;
  fetchImpl?: typeof fetch;
}

export async function runVideoCheck(
  file: File | Blob,
  options: VideoCheckOptions,
): Promise<Report> {
  const sha256 = await computeSha256(file);
  const filename = file instanceof File ? file.name : "video.mp4";

  if (!options.consent) {
    return {
      id: crypto.randomUUID(),
      kind: "video",
      createdAt: new Date().toISOString(),
      answer: "inconclusive",
      likelihood: PRIOR_LIKELIHOOD,
      manipulation: null,
      steps: [],
      reason: "Video check runs on the server and requires your permission before uploading.",
      nextStep: "Allow uploading this clip for face and voice checks, or verify the source directly.",
      sha256,
    };
  }

  const serverResults = await checkVideoOnServer(
    file,
    {
      baseUrl: options.serverUrl,
      consent: true,
      fetchImpl: options.fetchImpl,
    },
    filename,
  );

  const byId = new Map<TestId, TestResult>();
  for (const r of serverResults) {
    byId.set(r.id, r);
  }
  const availableTests = Array.from(byId.keys());

  return runAgent({
    id: crypto.randomUUID(),
    kind: "video",
    sha256,
    hasFace: byId.has("face_swap"),
    consent: true,
    language: options.language ?? "en",
    availableTests,
    runTest: async (test) => {
      const found = byId.get(test);
      if (!found) {
        throw new Error(`Missing server test result for ${test}`);
      }
      return found;
    },
  });
}
