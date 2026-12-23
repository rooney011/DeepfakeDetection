// The whole photo check in one call, wired as docs/ENGINE.md section 3 shows: hash, preparation, face search,
// the tests on the phone, the face-swap test on the server only with a face and consent, then the agent.

import type { Report, TestId } from "@dfd/contract";
import { type AgentInput, type Runner, runAgent } from "../agent";
import type { FaceFinder } from "../face/finder";
import type { PhotoModel } from "../photo/model";
import { preparePhoto } from "../photo/prepare";
import { photoRunners } from "../photo/runners";
import { type ServerOptions, serverRunners } from "../remote/client";
import { sha256Hex } from "../report";
import { FACE_SEARCH } from "../thresholds";
import { type LabelReader, originRunner } from "./origin";

export interface PhotoCheckInput {
  /** The photo exactly as the user picked it. Do not resize or compress it first. */
  file: Blob;
  /** From PhotoModel.load, loaded once and reused. */
  model: PhotoModel;
  /** From FaceFinder.create. Without it the engine cannot tell whether there is a face, and acts as if there is one. */
  finder?: Pick<FaceFinder, "find">;
  /**
   * The model server, for the face-swap test. consent is exactly what the user chose: ask first, never default
   * to true. Nothing is sent without it, and nothing is sent when no face is found.
   */
  server?: Omit<ServerOptions, "file">;
  /**
   * Reads the photo's own C2PA label on this device (c2paLabelReader in checks/c2pa-reader.ts). Without it the origin
   * test does not run. It runs right after the quality check, and a verified AI-made label ends the check there.
   */
  labels?: LabelReader;
  /** Abort to stop the check. The report still comes back. */
  signal?: AbortSignal;
  /** Called after each step with the likelihood after it. */
  onStep?: AgentInput["onStep"];
  id?: string;
  createdAt?: string;
}

/**
 * Checks one photo and returns its report. Throws only when the photo cannot be read (preparePhoto);
 * a test that fails becomes a failed step instead.
 */
export async function checkPhoto(input: PhotoCheckInput): Promise<Report> {
  const { file, model, finder, server, labels, signal, onStep, id, createdAt } = input;
  const consent = server?.consent === true;
  const sha256 = await sha256Hex(file); // the file as the user picked it, before any change
  const prepared = await preparePhoto(file); // throws if this browser cannot read the file
  const hasFace = await showsFace(file, finder, signal);

  const runners: Partial<Record<TestId, Runner>> = { ...photoRunners(prepared, model) };
  if (labels) runners.origin = originRunner(file, labels);
  if (server && consent && hasFace) {
    // Always added when it applies. Offline it fails and the report says so; left out, the engine could
    // answer "No sign of manipulation found" without the face-swap test.
    runners.face_swap = serverRunners({ ...server, file }).face_swap;
  }
  return runAgent({ kind: "photo", consent, hasFace, sha256, runners, signal, onStep, id, createdAt });
}

/**
 * Does the photo show a face? When we cannot tell (no finder, the finder failed, the check was stopped
 * during the search, or a long photo such as a chat screenshot showed no face) the answer is true. That is the
 * careful choice: with a face the engine never answers "No sign of manipulation found" unless the face-swap
 * test ran too (CLAUDE.md section 5).
 */
async function showsFace(file: Blob, finder: PhotoCheckInput["finder"], signal: AbortSignal | undefined): Promise<boolean> {
  if (!finder) return true;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    if ((await finder.find(bitmap, signal)).hasFace) return true;
    const long = Math.max(bitmap.width, bitmap.height) / Math.max(1, Math.min(bitmap.width, bitmap.height));
    return long > FACE_SEARCH.unsureAboveAspect;
  } catch {
    return true;
  } finally {
    bitmap?.close();
  }
}
