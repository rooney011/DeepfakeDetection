import type { Report } from "@deepfake/contract";
import { PRIOR_LIKELIHOOD, runAgent, type Language } from "@deepfake/engine";
import { checkVoiceOnServer } from "./server-client";
import { computeSha256 } from "./sha256";

export interface VoiceCheckOptions {
  consent: boolean;
  serverUrl?: string;
  language?: Language;
  fetchImpl?: typeof fetch;
}

export async function runVoiceCheck(
  file: File | Blob,
  options: VoiceCheckOptions,
): Promise<Report> {
  const sha256 = await computeSha256(file);
  const filename = file instanceof File ? file.name : "voice.wav";

  if (!options.consent) {
    return {
      id: crypto.randomUUID(),
      kind: "voice",
      createdAt: new Date().toISOString(),
      answer: "inconclusive",
      likelihood: PRIOR_LIKELIHOOD,
      manipulation: null,
      steps: [],
      reason: "Voice check runs on the server and requires your permission before uploading.",
      nextStep: "Allow uploading this clip for the voice check, or verify the speaker directly.",
      sha256,
    };
  }

  return runAgent({
    id: crypto.randomUUID(),
    kind: "voice",
    sha256,
    consent: true,
    language: options.language ?? "en",
    availableTests: ["voice"],
    runTest: async (test) => {
      if (test !== "voice") {
        throw new Error(`Unexpected test for voice check: ${test}`);
      }
      return checkVoiceOnServer(
        file,
        {
          baseUrl: options.serverUrl,
          consent: true,
          fetchImpl: options.fetchImpl,
        },
        filename,
      );
    },
  });
}
