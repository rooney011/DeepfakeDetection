// Lets the agent use the model server for the face-swap and voice tests (CLAUDE.md section 5).
// Media leaves the phone only when the user agreed (rule 7). Every failure throws a PlainError with one
// plain sentence that has Telugu and Hindi entries; the agent keeps it as the finding of the failed step.
// Browser only: no Node modules.

import type { TestId, TestResult } from "@dfd/contract";
import type { Runner } from "../agent";
import { PlainError } from "../errors";
import { canTranslate } from "../i18n/translate";
import { TESTS, TIME_BUDGET_MS } from "../thresholds";

export interface ServerOptions {
  /** Address of the model server, for example the https address printed by server/run.sh. */
  baseUrl: string;
  /** The photo, voice note or video to check. It is sent as is, under a neutral file name. */
  file: Blob;
  /** The user agreed to send this media to our server. Without it nothing is sent. */
  consent: boolean;
  /** Only tests replace it. */
  fetch?: typeof fetch;
  /** How long to wait for one answer. Defaults to the agent's time budget. */
  timeoutMs?: number;
}

export interface ServerHealth {
  /** Each model's state: "ready", "loading", "not loaded" or "failed: ...". */
  models: Record<string, string>;
  /** The server is busy with another check. */
  busy: boolean;
}

/** How long serverHealth waits before it reports the server as unreachable. */
const HEALTH_TIMEOUT_MS = 5_000;
/** Longest server message we pass on. */
const MAX_DETAIL_CHARS = 300;

export const remoteWords = {
  noConsent: "Media is sent to our server only after you agree. Nothing was sent.",
  noAddress: "No server address is set.",
  unreachable: "Could not reach the model server. Check the connection and the server address.",
  timeout: "The model server took too long to answer.",
  unreadable: "The model server sent an answer we could not read.",
  httpError: (status: number) => `The model server could not check this file (error ${status}).`,
} as const;

/** Face-swap test for a photo, and voice test for a voice note. Use the one that fits the file. */
export function serverRunners(options: ServerOptions): { face_swap: Runner; voice: Runner } {
  return {
    face_swap: async () => toTestResult(await postMedia("/check/face", options), "face_swap"),
    voice: async () => toTestResult(await postMedia("/check/voice", options), "voice"),
  };
}

/**
 * Face-swap and voice tests for a video. The server checks both in one request, shared by the two tests.
 * A good answer is kept and reused. A failed one is kept only until each test has had it once, so one run of
 * the agent sends one request; when a test asks again after a failure, a new request goes out (the server or
 * the tunnel may be back).
 */
export function videoRunners(options: ServerOptions): { face_swap: Runner; voice: Runner } {
  let shared: { answer: Promise<unknown>; failed: boolean; takenBy: Set<TestId> } | null = null;
  const both = (id: TestId): Promise<unknown> => {
    if (options.consent !== true) return Promise.reject(new PlainError(remoteWords.noConsent));
    if (shared?.failed && shared.takenBy.has(id)) shared = null;
    if (!shared) {
      const request = { answer: postMedia("/check/video", options), failed: false, takenBy: new Set<TestId>() };
      request.answer.catch(() => (request.failed = true));
      shared = request;
    }
    shared.takenBy.add(id);
    return shared.answer;
  };
  const pick = async (id: TestId): Promise<TestResult> => {
    const body = await both(id);
    if (!Array.isArray(body)) throw new PlainError(remoteWords.unreadable);
    return toTestResult(body.find((r) => isRecord(r) && r.id === id), id);
  };
  return { face_swap: () => pick("face_swap"), voice: () => pick("voice") };
}

/** The server's /health answer, or null when it cannot be reached or answers with something else. */
export async function serverHealth(
  baseUrl: string,
  fetchFn?: typeof fetch,
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): Promise<ServerHealth | null> {
  try {
    const send = fetchFn ?? defaultFetch;
    const body = await withTimeout(async (signal) => {
      const response = await send(address(baseUrl, "/health"), { method: "GET", signal });
      return response.ok ? readJson(response) : undefined;
    }, timeoutMs);
    if (!isRecord(body) || !isRecord(body.models)) return null;
    const models: Record<string, string> = {};
    for (const [name, state] of Object.entries(body.models)) if (typeof state === "string") models[name] = state;
    return { models, busy: body.busy === true };
  } catch {
    return null;
  }
}

/** Checks a server answer and keeps only the TestResult fields. Throws on anything unexpected. */
export function toTestResult(value: unknown, expected: TestId): TestResult {
  const bad = () => new PlainError(remoteWords.unreadable);
  if (!isRecord(value)) throw bad();
  const { id, source = "real", status = "done", probability, sign, finding, ms } = value;
  if (!isOneOf(id, KNOWN_IDS) || id !== expected) throw bad();
  if (!isOneOf(sign, SIGNS) || !isOneOf(source, SOURCES) || !isOneOf(status, STATUSES)) throw bad();
  const probabilityOk =
    probability === null || (typeof probability === "number" && Number.isFinite(probability) && probability >= 0 && probability <= 1);
  if (!probabilityOk) throw bad();
  if (typeof finding !== "string" || typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) throw bad();
  return { id, source, status, probability, sign, finding, ms };
}

const KNOWN_IDS = Object.keys(TESTS) as readonly TestId[];
const SIGNS = ["strong_fake", "weak_fake", "none", "not_useful"] as const satisfies readonly TestResult["sign"][];
const SOURCES = ["real", "sample"] as const satisfies readonly TestResult["source"][];
const STATUSES = ["done", "skipped", "failed"] as const satisfies readonly TestResult["status"][];

async function postMedia(path: string, options: ServerOptions): Promise<unknown> {
  // Second guard for rule 7: the agent already refuses server tests without consent.
  if (options.consent !== true) throw new PlainError(remoteWords.noConsent);
  const url = address(options.baseUrl, path);
  const send = options.fetch ?? defaultFetch;
  const form = new FormData();
  form.append("file", options.file, "media");
  form.append("consent", "true");
  return withTimeout(async (signal) => {
    let response: Response;
    try {
      response = await send(url, { method: "POST", body: form, signal });
    } catch {
      throw new PlainError(remoteWords.unreachable);
    }
    const body = await readJson(response);
    if (!response.ok) throw refused(response.status, detailOf(body));
    if (body === undefined) throw new PlainError(remoteWords.unreadable);
    return body;
  }, options.timeoutMs ?? TIME_BUDGET_MS);
}

/** Runs work with a time limit. On timeout it rejects first, then aborts the request. */
async function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new PlainError(remoteWords.timeout));
      controller.abort();
    }, ms);
  });
  const running = work(controller.signal);
  running.catch(() => undefined); // a late failure after the timeout must not become an unhandled error
  try {
    return await Promise.race([running, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function address(baseUrl: string, path: string): string {
  const base = baseUrl.trim().replace(/\/+$/, "");
  if (!base) throw new PlainError(remoteWords.noAddress);
  return base + path;
}

/** The parsed body, or undefined when it is not JSON. */
async function readJson(response: Response): Promise<unknown> {
  try {
    return JSON.parse(await response.text()) as unknown;
  } catch {
    return undefined;
  }
}

/** FastAPI puts a plain sentence in "detail" for the errors we raise. Validation errors carry a list instead. */
function detailOf(body: unknown): string | null {
  if (!isRecord(body) || typeof body.detail !== "string") return null;
  const detail = body.detail.trim();
  return detail ? detail.slice(0, MAX_DETAIL_CHARS) : null;
}

/**
 * The error for a refused request. Our server's own sentences (main.py, each with Telugu and Hindi entries) are
 * passed on as they are. Any other detail, such as FastAPI's "Not Found" or a sentence not yet translated, gives
 * the sentence with the status number instead; the detail itself stays in the error's cause.
 */
function refused(status: number, detail: string | null): PlainError {
  if (detail !== null && canTranslate(detail)) return new PlainError(detail);
  return new PlainError(remoteWords.httpError(status), detail === null ? undefined : { cause: detail });
}

const defaultFetch: typeof fetch = (input, init) => fetch(input, init);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}
