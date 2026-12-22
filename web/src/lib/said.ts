"use client";
// "Check what was said" (website /check-said, phone /m/said). A judge asked for it.
//
// The user gives a video or voice note. With their consent only (CLAUDE.md rule 7), it goes to our server's
// POST /check/claims, which writes down the words, picks the claims that can be checked, and has Google's Gemini AI
// with Google Search read the web for each one. The team approved this as the one exception to rule 8: here an AI
// reads the sources and says whether they support or contradict each claim. So every claim is marked "Read by AI".
//
// - This result is separate from the fake check (rule 4 in spirit): it never says whether the video is fake, and it
//   is never merged with, or shown as, a fake-check answer. Never "true", "false", "real", "lying" or "genuine".
// - Nothing is kept (rule 6): not the file, not the transcript, not the claims. The result lives only in the open
//   page's memory. No localStorage, no reports list.
// - A malformed answer from the server becomes a plain error. It is never patched up into a result (rule 1).
// Browser only: call the request from event handlers, never while rendering.
import { useCallback, useEffect, useRef, useState } from "react";
import { CALLER_ANSWER_COLOURS } from "./caller";
import { serverUrl } from "./settings";

export type ClaimAnswer = "contradicted" | "supported" | "cannot_confirm";
export type SaidNote = "no_speech" | "no_claims";

export interface ClaimSource {
  /** The site's name, shown as the link text. */
  site: string;
  /** Always http or https: anything else makes the whole answer unreadable. */
  url: string;
}

export interface Claim {
  /** The claim in English. */
  text: string;
  /** The original words it comes from, in the language spoken. */
  said: string;
  answer: ClaimAnswer;
  /** One or two short plain sentences. */
  reason: string;
  sources: ClaimSource[];
}

/** The 200 answer of POST /check/claims, checked by parseSaidResult. */
export interface SaidResult {
  /** "sample" when the server did not use the real reader: then the page shows "Sample" (rule 1). */
  source: "real" | "sample";
  read_by: "ai";
  seconds: number;
  language: string;
  transcript: string;
  /** Why there are no claims. Null when there are some. */
  note: SaidNote | null;
  claims: Claim[];
}

/** The only three answer labels. Never "true", "false", "real", "lying" or "genuine". */
export const SAID_ANSWER_WORDS: Readonly<Record<ClaimAnswer, string>> = {
  contradicted: "Sources contradict this",
  supported: "Sources support this",
  cannot_confirm: "Cannot confirm",
};

/**
 * Colours already on the pages: "Likely a scam" for contradicted, "Cannot confirm this caller" for cannot_confirm,
 * and the cyan of "No sign of manipulation found" on the file screens for supported.
 */
export const SAID_ANSWER_COLOURS: Readonly<Record<ClaimAnswer, string>> = {
  contradicted: CALLER_ANSWER_COLOURS.likely_scam,
  supported: "#0BEBE9",
  cannot_confirm: CALLER_ANSWER_COLOURS.cannot_confirm,
};

export const SAID_NOTE_WORDS: Readonly<Record<SaidNote, string>> = {
  no_speech: "We did not hear any speech in this file.",
  no_claims: "We heard speech, but nothing in it can be checked against public sources.",
};

/** The fixed words of both pages, so the website and the phone say the same thing. */
export const SAID_WORDS = {
  title: "Check what was said",
  limit:
    "This checks the words, not whether the video is fake. A fake video can say something correct, and a real person can be wrong.",
  consent: "Send it to our server and to Google's Gemini AI, which writes down the words and reads the web.",
  consentNote: "Off until you agree. The server deletes the file after the check.",
  pickTitle: "Choose a video or voice note",
  runningTitle: "Checking what was said",
  idleLine: "A video or voice note of up to 25 MB. Nothing is sent until you tick the box and press Check.",
  readyLine: "Tick the box to agree, then press Check.",
  progress: "Writing down what was said and reading the web. This can take a minute.",
  nextStepLabel: "Next step, always",
  nextStep: "Open the sources and read them yourself before you share or act on it.",
  readByAi: "Read by AI",
  sample: "Sample",
  transcriptLabel: "What was said",
  saidLabel: "Words in the file",
  sourcesLabel: "Sources",
  noSources: "No sources came back for this claim.",
  aiCardTitle: "Read by AI",
  aiCardText:
    "Google's Gemini AI writes down the words, picks the claims and reads the web for each one. It can miss or misread things.",
  chip: "Needs our server",
} as const;

/** The server's upload limit (server/app/thresholds.py) and its own sentence for it. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** The server takes up to about a minute. The /api pass-through waits as long (experimental.proxyTimeout). */
export const SAID_TIMEOUT_MS = 120_000;
/** Longest server sentence passed on. */
const MAX_DETAIL_CHARS = 300;

export const SAID_ERRORS = {
  noFile: "Choose a video or voice note first.",
  notMedia: "This file cannot be checked. Choose a video or voice note.",
  noConsent: "Tick the box to agree first. Nothing was sent.",
  serverNoConsent: "Media is sent to our server only after you agree. Nothing was sent.",
  tooBig: "The file is larger than 25 MB.",
  unreachable: "Could not reach the model server. Check the connection and the server address.",
  timeout: "The check took too long. Please try again.",
  unreadable: "The server sent an answer we could not read, so nothing is shown. Please try again.",
  notSetUp: "The check of what was said is not set up on this server.",
  didNotFinish: "The check did not finish. Please try again.",
  noSound: "This file could not be read, or it has no sound.",
  stopping: "Stopping the check.",
  stopped: "Stopped. Nothing is shown.",
  httpError: (status: number) => `The server could not check this file (error ${status}).`,
} as const;

/** An error whose message is a plain sentence for the screen. */
export class SaidError extends Error {
  override name = "SaidError";
}

/** Lets the picker offer voice notes whose type the phone does not name, such as WhatsApp's .opus. */
export const SAID_ACCEPT = "audio/*,video/*,.opus,.ogg,.oga,.amr,.m4a,.aac,.mp3,.wav,.flac,.weba,.mp4,.mov,.m4v,.webm,.mkv,.3gp,.avi";

const MEDIA_EXTENSIONS = [
  "mp3", "m4a", "aac", "ogg", "oga", "opus", "wav", "flac", "amr", "weba",
  "mp4", "mov", "m4v", "webm", "mkv", "3gp", "avi",
];

/** True for a video or a voice note (by type, or by extension when the phone names no type). */
export function isSaidFile(file: File): boolean {
  const type = file.type.toLowerCase();
  if (type.startsWith("audio/") || type.startsWith("video/")) return true;
  if (type && type !== "application/octet-stream") return false; // a photo, a document...
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return MEDIA_EXTENSIONS.includes(ext);
}

export interface SaidRequest {
  file: File;
  /** Exactly what the user ticked. Without it nothing is sent. */
  consent: boolean;
  /** The model server address: serverUrl() from lib/settings, the same as the file check. */
  serverUrl: string;
  /** Abort to stop: the upload or the wait is cancelled at once. */
  signal?: AbortSignal;
  /** Only tests replace these. */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Sends the file to POST {server}/check/claims and returns the checked answer. Throws a SaidError with a plain
 * sentence for every failure, or the signal's reason when stopped. Nothing is sent without consent.
 */
export async function checkSaid({ file, consent, serverUrl: base, signal, fetch: send = defaultFetch, timeoutMs = SAID_TIMEOUT_MS }: SaidRequest): Promise<SaidResult> {
  if (consent !== true) throw new SaidError(SAID_ERRORS.noConsent); // rule 7
  if (!isSaidFile(file)) throw new SaidError(SAID_ERRORS.notMedia);
  if (file.size > MAX_UPLOAD_BYTES) throw new SaidError(SAID_ERRORS.tooBig); // the server would refuse it anyway
  const address = base.trim().replace(/\/+$/, "");
  if (!address) throw new SaidError(SAID_ERRORS.unreachable);
  signal?.throwIfAborted();

  const form = new FormData();
  form.append("file", file, "media"); // a neutral name: the file's own name is not sent
  form.append("consent", "true");

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onStop = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", onStop, { once: true });
  try {
    let response: Response;
    let text: string;
    try {
      response = await send(`${address}/check/claims`, { method: "POST", body: form, signal: controller.signal });
      text = await response.text();
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      if (timedOut) throw new SaidError(SAID_ERRORS.timeout);
      throw new SaidError(SAID_ERRORS.unreachable, { cause: error });
    }
    let body: unknown;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = undefined;
    }
    if (!response.ok) throw refused(response.status, body);
    return parseSaidResult(body);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onStop);
  }
}

/** The server's own sentence (FastAPI's "detail"), or a fixed one by status. */
function refused(status: number, body: unknown): SaidError {
  if (status === 404 || status === 405) return new SaidError(SAID_ERRORS.notSetUp); // a server without this check
  const detail = isRecord(body) && typeof body.detail === "string" ? body.detail.trim().slice(0, MAX_DETAIL_CHARS) : "";
  if (detail) return new SaidError(detail);
  if (status === 403) return new SaidError(SAID_ERRORS.serverNoConsent);
  if (status === 413) return new SaidError(SAID_ERRORS.tooBig);
  if (status === 400 || status === 422) return new SaidError(SAID_ERRORS.noSound);
  if (status === 503) return new SaidError(SAID_ERRORS.notSetUp);
  if (status === 502 || status === 504) return new SaidError(SAID_ERRORS.didNotFinish);
  return new SaidError(SAID_ERRORS.httpError(status));
}

const ANSWERS = ["contradicted", "supported", "cannot_confirm"] as const satisfies readonly ClaimAnswer[];
const NOTES = ["no_speech", "no_claims"] as const satisfies readonly SaidNote[];

/**
 * Checks every field of the server's answer. Anything missing, of the wrong kind, or a source link that is not
 * http or https makes the whole answer unreadable: nothing is guessed or filled in.
 */
export function parseSaidResult(body: unknown): SaidResult {
  const bad = () => new SaidError(SAID_ERRORS.unreadable);
  if (!isRecord(body)) throw bad();
  const { source, read_by, seconds, language, transcript, claims } = body;
  const note = body.note === undefined ? null : body.note;
  if (source !== "real" && source !== "sample") throw bad();
  if (read_by !== "ai") throw bad();
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) throw bad();
  if (typeof language !== "string" || typeof transcript !== "string") throw bad();
  if (note !== null && !isOneOf(note, NOTES)) throw bad();
  if (!Array.isArray(claims)) throw bad();
  const parsed = claims.map((claim) => parseClaim(claim, bad));
  // The note says why there are no claims: one or the other, never both, never neither.
  if ((note === null) === (parsed.length === 0)) throw bad();
  return { source, read_by, seconds, language, transcript, note, claims: parsed };
}

function parseClaim(value: unknown, bad: () => SaidError): Claim {
  if (!isRecord(value)) throw bad();
  const { text, said, answer, reason, sources } = value;
  if (!isText(text) || typeof said !== "string" || !isOneOf(answer, ANSWERS) || !isText(reason)) throw bad();
  if (!Array.isArray(sources)) throw bad();
  return { text, said, answer, reason, sources: sources.map((source) => parseSource(source, bad)) };
}

function parseSource(value: unknown, bad: () => SaidError): ClaimSource {
  if (!isRecord(value) || !isText(value.site) || typeof value.url !== "string") throw bad();
  let url: URL;
  try {
    url = new URL(value.url);
  } catch {
    throw bad();
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw bad(); // never a javascript: or data: link
  return { site: value.site, url: url.href };
}

/** Words for whatever checkSaid threw. */
export function saidErrorWords(error: unknown): string {
  if (error instanceof SaidError) return error.message;
  return SAID_ERRORS.didNotFinish;
}

export interface SaidCheckState {
  /** Exactly what the user ticked. Unticked when the page opens. */
  consent: boolean;
  setConsent: (consent: boolean) => void;
  /** The chosen file, held in memory only until the page closes or another is chosen. */
  file: File | null;
  /** Holds a file for the check. Nothing is sent until start() with consent. */
  pick: (file: File | undefined) => void;
  running: boolean;
  /** One plain line: progress, or why the last try gave no result. Null when there is nothing to say. */
  line: string | null;
  /** The last result, kept only while this page is open. */
  result: SaidResult | null;
  /** Sends the file, only when it is ticked. Without consent it says so and sends nothing. */
  start: () => void;
  /** Cancels the request. */
  stop: () => void;
}

/** The state behind both "Check what was said" pages. Nothing in it is saved anywhere. */
export function useSaidCheck(): SaidCheckState {
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [result, setResult] = useState<SaidResult | null>(null);
  const current = useRef<AbortController | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      current.current?.abort(); // the user left the page: cancel the request
    };
  }, []);

  const pick = useCallback((picked: File | undefined) => {
    if (!picked || current.current) return;
    setResult(null);
    if (!isSaidFile(picked)) {
      setFile(null);
      setLine(SAID_ERRORS.notMedia);
      return;
    }
    setFile(picked);
    setLine(null);
  }, []);

  const start = useCallback(() => {
    if (current.current) return;
    if (!file) {
      setLine(SAID_ERRORS.noFile);
      return;
    }
    if (!consent) {
      setLine(SAID_ERRORS.noConsent); // rule 7: nothing is sent
      return;
    }
    const controller = new AbortController();
    current.current = controller;
    setRunning(true);
    setResult(null);
    setLine(SAID_WORDS.progress);
    void checkSaid({ file, consent, serverUrl: serverUrl(), signal: controller.signal })
      .then((answer) => {
        if (!mounted.current) return;
        if (controller.signal.aborted) {
          setLine(SAID_ERRORS.stopped);
          return;
        }
        setResult(answer);
        setLine(null);
      })
      .catch((error: unknown) => {
        if (mounted.current) setLine(controller.signal.aborted ? SAID_ERRORS.stopped : saidErrorWords(error));
      })
      .finally(() => {
        current.current = null;
        if (mounted.current) setRunning(false);
      });
  }, [consent, file]);

  const stop = useCallback(() => {
    if (!current.current || current.current.signal.aborted) return;
    current.current.abort();
    setLine(SAID_ERRORS.stopping);
  }, []);

  return { consent, setConsent, file, pick, running, line, result, start, stop };
}

/** The grey line under the picker when there is nothing else to say. */
export function saidIdleLine(state: Pick<SaidCheckState, "file" | "consent">): string {
  if (!state.file) return SAID_WORDS.idleLine;
  return state.consent ? "Press Check to send it." : SAID_WORDS.readyLine;
}

const defaultFetch: typeof fetch = (input, init) => fetch(input, init);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}
