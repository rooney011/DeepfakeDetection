// The file check behind the "Check a file" screens (website /check-file and phone /m/file): a photo, a voice note
// or a short video. Browser only: call it from event handlers or effects, never while rendering.
//
// - A photo is checked on this device with the engine's checkPhoto (docs/ENGINE.md section 3). Only with a face
//   and the user's consent does it go to the model server, for the face-swap test.
// - A voice note or a video is checked on the model server, and only with the user's consent (CLAUDE.md rule 7).
//   Without consent the engine sends nothing and the report says so.
// The file is held in memory for the check only. Nothing here stores it (rule 6): only the Report is saved, by the page.
import {
  FaceFinder,
  PhotoModel,
  PlainError,
  c2paLabelReader,
  checkPhoto,
  originRunner,
  isPlainError,
  runAgent,
  serverHealth,
  serverRunners,
  sha256Hex,
  translate,
  videoRunners,
  type LabelReader,
  type Lang,
  type Report,
  type Runner,
  type Step,
} from "@dfd/engine";
import { ENGINE_FILES } from "./engineFiles";

export type FileKind = "photo" | "voice" | "video";

/** Lets the file picker offer files whose type the phone does not name, such as WhatsApp voice notes (.opus). */
export const FILE_ACCEPT = "image/*,audio/*,video/*,.opus,.ogg,.oga,.amr,.m4a,.aac,.heic,.heif";

const EXTENSIONS: Record<FileKind, readonly string[]> = {
  photo: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif", "heic", "heif", "tif", "tiff"],
  voice: ["mp3", "m4a", "aac", "ogg", "oga", "opus", "wav", "flac", "amr", "weba"],
  video: ["mp4", "mov", "m4v", "webm", "mkv", "3gp", "avi"],
};

/** What kind of check fits this file, or null when it is none of the three. */
export function fileKind(file: File): FileKind | null {
  const type = file.type.toLowerCase();
  if (type.startsWith("image/")) return "photo";
  if (type.startsWith("audio/")) return "voice";
  if (type.startsWith("video/")) return "video";
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  for (const kind of ["photo", "voice", "video"] as const) if (EXTENSIONS[kind].includes(ext)) return kind;
  return null;
}

let model: Promise<PhotoModel> | null = null;
let finder: Promise<FaceFinder | undefined> | null = null;

/** The photo model, loaded on first use and kept while the site is open. 24 MB the first time, then from the cache. */
export function photoModel(): Promise<PhotoModel> {
  if (!model) {
    model = PhotoModel.load({ modelUrl: ENGINE_FILES.modelUrl, wasmPaths: ENGINE_FILES.ortBase });
    model.catch(() => (model = null)); // allows another try, for example once the phone is back online
  }
  return model;
}

/**
 * The face finder, loaded on first use and kept. If it cannot start this gives undefined, and checkPhoto then acts
 * as if the photo shows a face: the careful choice, which never gives a wrong "No sign of manipulation found".
 */
export function faceFinder(): Promise<FaceFinder | undefined> {
  if (!finder) {
    finder = FaceFinder.create({ wasmBase: ENGINE_FILES.mediapipeBase, modelUrl: ENGINE_FILES.faceModelUrl }).catch(() => {
      finder = null; // try again next time
      return undefined;
    });
  }
  return finder;
}

let labels: LabelReader | null = null;

/**
 * Reads a file's own C2PA label (the origin test) on this device. Nothing is uploaded or fetched from elsewhere: the
 * C2PA library's WASM and the trust list come from this site's engine files. The library loads only for a file that
 * carries a label, and is then kept.
 */
export function labelReader(): LabelReader {
  if (!labels) {
    const { c2paWasmUrl, c2paTrustUrl } = ENGINE_FILES;
    if (!c2paWasmUrl || !c2paTrustUrl) throw new Error("ENGINE_FILES has no C2PA files.");
    labels = c2paLabelReader({ wasmUrl: c2paWasmUrl, trustListUrl: c2paTrustUrl });
  }
  return labels;
}

/** The server's upload limit (server/app/thresholds.py), and its own sentence for it, which has Telugu and Hindi. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const TOO_BIG = "The file is larger than 25 MB.";

/** Rejects as soon as the signal is aborted (at once if it already is), so a Stop does not wait for a download. */
function stopped(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    const fail = () => reject(new Error("Stopped."));
    if (signal.aborted) fail();
    else signal.addEventListener("abort", fail, { once: true });
  });
}

/** What the check is doing before its first step, so the page can say so. */
export type FilePhase = "loading_model" | "loading_labels" | "checking" | "sending";

export interface FileCheckInput {
  /** The file exactly as the user picked it. Never resized or compressed first: the hash is of the original. */
  file: File;
  kind: FileKind;
  /** Exactly what the user chose. Unticked by default; never true unless they ticked it. */
  consent: boolean;
  /** The model server address (serverUrl() in lib/settings). */
  serverUrl: string;
  /** Abort to stop the check: no other test starts and nothing more is sent. */
  signal?: AbortSignal;
  onPhase?: (phase: FilePhase) => void;
  onStep?: (step: Step, likelihood: number) => void;
}

/**
 * Runs the check that fits the file and returns its report. Throws only when the photo cannot be opened, the photo
 * model cannot load, or a file sent with consent is over the server's limit. Show fileErrorWords(error) then.
 * A test that fails gives a report with a failed step instead.
 */
export async function runFileCheck({ file, kind, consent, serverUrl, signal, onPhase, onStep }: FileCheckInput): Promise<Report> {
  // A file that carries an origin label needs the label reader (9 MB the first time). It loads here, before the
  // check's clock starts, as the photo model does: over a slow connection it took longer than the whole check may.
  const readyToReadLabels = async () => {
    if (kind === "voice") return;
    const preparing = labelReader().prepare?.(file, () => onPhase?.("loading_labels")) ?? Promise.resolve();
    await (signal ? Promise.race([preparing, stopped(signal)]) : preparing);
  };
  if (kind === "photo") {
    onPhase?.("loading_model");
    const loading = Promise.all([photoModel(), faceFinder()]);
    loading.catch(() => undefined); // it carries on for the next check; a late failure must not go unhandled
    // Stop works while the model is still loading: the load keeps going in the background for the next check.
    const [loadedModel, loadedFinder] = await (signal ? Promise.race([loading, stopped(signal)]) : loading);
    await readyToReadLabels();
    onPhase?.("checking");
    return checkPhoto({
      file,
      model: loadedModel,
      finder: loadedFinder,
      server: { baseUrl: serverUrl, consent }, // nothing is sent without consent, or when no face is found
      labels: labelReader(), // the origin test, on this device: runs right after the quality check
      signal,
      onStep,
    });
  }

  // Voice notes are checked on the server only. Videos first get the origin test on this device, then the server.
  // Without consent nothing is sent, so no size limit applies.
  if (consent && file.size > MAX_UPLOAD_BYTES) throw new PlainError(TOO_BIG);
  await readyToReadLabels();
  onPhase?.(consent && kind === "voice" ? "sending" : "checking");
  const sha256 = await sha256Hex(file);
  if (kind === "voice") {
    return runAgent({
      kind: "voice",
      consent,
      hasFace: false,
      sha256,
      runners: { voice: serverRunners({ baseUrl: serverUrl, file, consent }).voice },
      signal,
      onStep,
    });
  }
  return runAgent({
    kind: "video",
    consent,
    // We do not look for a face in the video on this device, so we act as if there is one: the careful choice.
    // If the server finds none, its step says so, and the answer cannot be "No sign of manipulation found".
    hasFace: true,
    sha256,
    runners: {
      // The origin test runs first, on this device. A verified AI-made label ends the check: nothing is sent.
      origin: originRunner(file, labelReader()),
      ...sayingSending(videoRunners({ baseUrl: serverUrl, file, consent }), onPhase), // one upload, picture and sound scored separately
    },
    signal,
    onStep,
  });
}

/** The server runners, telling the page "sending" when the first one starts, not before. */
function sayingSending<T extends Record<string, Runner>>(runners: T, onPhase: FileCheckInput["onPhase"]): T {
  const out: Record<string, Runner> = {};
  for (const [test, run] of Object.entries(runners)) {
    out[test] = (signal) => {
      onPhase?.("sending");
      return run(signal);
    };
  }
  return out as T;
}

/** Words to show when runFileCheck throws, in the user's language. */
export function fileErrorWords(error: unknown, lang: Lang): string {
  if (isPlainError(error)) return translate(error.message, lang);
  const message = error instanceof Error ? error.message : "";
  // PhotoModel.load: "Could not load the photo model (404)." and the like. Other messages are not meant for people.
  if (message.startsWith("Could not load the photo model")) return translate(message, lang);
  return translate("This test could not finish.", lang);
}

/** What the model server can do now, for the "What we can test today" list. */
export type ServerPill = "ready" | "loading" | "off";

export interface FileServerStatus {
  voice: ServerPill;
  /** A video needs both the face and the voice model. */
  video: ServerPill;
}

/** Asks the server's /health (no media is sent). Off when it cannot be reached within 5 seconds. */
export async function fileServerStatus(baseUrl: string): Promise<FileServerStatus> {
  const health = await serverHealth(baseUrl);
  if (!health) return { voice: "off", video: "off" };
  const pill = (state: string | undefined): ServerPill =>
    state === "ready" ? "ready" : state === "loading" || state === "not loaded" ? "loading" : "off";
  const voice = pill(health.models.voice);
  const face = pill(health.models.face);
  const video: ServerPill = voice === "ready" && face === "ready" ? "ready" : voice === "off" || face === "off" ? "off" : "loading";
  return { voice, video };
}
