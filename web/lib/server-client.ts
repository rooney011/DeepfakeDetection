import type { TestResult } from "@deepfake/contract";

export const MAX_SERVER_UPLOAD_BYTES = 25 * 1024 * 1024;

export interface ServerHealth {
  status: "ok";
  models: {
    voice: boolean;
    face: boolean;
  };
  maxUploadMb: number;
  queueBusy: boolean;
}

export interface ServerRequestOptions {
  baseUrl?: string;
  consent: boolean;
  fetchImpl?: typeof fetch;
}

export function getDefaultServerUrl(): string {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_SERVER_URL) {
    return process.env.NEXT_PUBLIC_SERVER_URL.trim().replace(/\/+$/, "");
  }
  return "http://localhost:8000";
}

export function normalizeServerUrl(baseUrl?: string): string {
  const raw = (baseUrl ?? getDefaultServerUrl()).trim().replace(/\/+$/, "");
  if (!raw) {
    throw new Error("Server URL is empty.");
  }
  return raw;
}

export function getServerWsUrl(roomCode: string, baseUrl?: string): string {
  const httpUrl = normalizeServerUrl(baseUrl);
  const wsBase = httpUrl.replace(/^http:\/\//i, "ws://").replace(/^https:\/\//i, "wss://");
  return `${wsBase}/room/${encodeURIComponent(roomCode.trim())}`;
}

export async function fetchServerHealth(
  baseUrl?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ServerHealth> {
  const url = `${normalizeServerUrl(baseUrl)}/health`;
  const res = await fetchImpl(url, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status}).`);
  }
  return (await res.json()) as ServerHealth;
}

async function postMediaForCheck<T>(
  endpoint: "/check/voice" | "/check/face" | "/check/video",
  file: Blob,
  filename: string,
  options: ServerRequestOptions,
): Promise<T> {
  if (!options.consent) {
    throw new Error("User consent (consent=true) is required before sending media to the server.");
  }
  if (file.size === 0) {
    throw new Error("Selected file is empty.");
  }
  if (file.size > MAX_SERVER_UPLOAD_BYTES) {
    throw new Error("File is larger than the 25 MB server limit.");
  }

  const form = new FormData();
  form.append("file", file, filename);
  form.append("consent", "true");

  const fetchFn = options.fetchImpl ?? fetch;
  const url = `${normalizeServerUrl(options.baseUrl)}${endpoint}`;
  const res = await fetchFn(url, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    let detail = `Server returned HTTP ${res.status}.`;
    try {
      const payload = (await res.json()) as { detail?: string };
      if (payload.detail) detail = payload.detail;
    } catch {
      // Keep status message if response is not JSON.
    }
    throw new Error(detail);
  }

  return (await res.json()) as T;
}

export async function checkVoiceOnServer(
  file: Blob,
  options: ServerRequestOptions,
  filename = "voice.wav",
): Promise<TestResult> {
  return postMediaForCheck<TestResult>("/check/voice", file, filename, options);
}

export async function checkFaceOnServer(
  file: Blob,
  options: ServerRequestOptions,
  filename = "photo.jpg",
): Promise<TestResult> {
  return postMediaForCheck<TestResult>("/check/face", file, filename, options);
}

export async function checkVideoOnServer(
  file: Blob,
  options: ServerRequestOptions,
  filename = "video.mp4",
): Promise<TestResult[]> {
  return postMediaForCheck<TestResult[]>("/check/video", file, filename, options);
}
