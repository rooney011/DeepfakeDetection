// Origin label test (TESTS.origin): reads the file's own C2PA label ("Content Credentials") on this device.
// Nothing is uploaded and nothing is fetched: the label is checked against the file's own bytes and the trust list
// we ship (checks/c2pa-trust-list.pem). The C2PA library itself is in checks/c2pa-reader.ts; this file is pure, so the
// engine's tests can drive every branch with a fake reader.
//
// The rules (team decision, 23 Dec):
// - A label decides alone only when (a) its signature verifies, (b) the file is unchanged since it was signed, (c) the
//   signer chains to a trust anchor we ship, and it says AI (trainedAlgorithmicMedia or
//   compositeWithTrainedAlgorithmicMedia on the active manifest). Only then does the result get a probability.
// - Everything else has no probability and changes nothing: no label, a label we cannot read, an AI label that fails
//   (a), (b) or (c), and a label that says a camera made it or does not say AI. The finding says only what the label
//   says, never "real" (CLAUDE.md rule 2), and never calls the label proof.

import type { TestResult } from "@dfd/contract";
import type { Runner } from "../agent";
import { signFor } from "../evidence";
import { ORIGIN } from "../thresholds";
import { originWords } from "../words";

/** What the file's label says about how the media was made. */
export type OriginSource = "ai" | "camera" | "other";

/** What a label reader found in one file. */
export type OriginLabel =
  | { status: "none" }
  /** There is a label, but the library could not read it (broken, or a format it cannot open). */
  | { status: "unreadable" }
  | {
      status: "read";
      /** (a) The claim's signature verifies against its own certificate. */
      signatureValid: boolean;
      /** (b) The file's bytes match the hashes in the label: nothing changed since it was signed. */
      hashesMatch: boolean;
      /** (c) The signing certificate chains to a trust anchor we ship. */
      trusted: boolean;
      /** The signing certificate's organisation, already plain text, or null. */
      signer: string | null;
      source: OriginSource;
    };

/** Reads one file's label. The real one is c2paLabelReader (checks/c2pa-reader.ts). */
export type LabelReader = ((file: Blob, signal?: AbortSignal) => Promise<OriginLabel>) & {
  /**
   * Gets ready to read this file before the check's clock starts: when the file carries a label and the reader's
   * own files (9 MB the first time) are not loaded yet, it calls onLoading and loads them. Over a slow connection
   * that download can take longer than the whole check may, so it must not happen inside the timed test.
   * Never throws: if loading fails, the test itself says the label could not be read.
   */
  prepare?: (file: Blob, onLoading?: () => void) => Promise<void>;
};

/** All three checks passed: the only label that may decide. */
export const labelVerified = (label: OriginLabel): boolean =>
  label.status === "read" && label.signatureValid && label.hashesMatch && label.trusted;

const withSigner = (sentence: string, signer: string): string => sentence.replace("{1}", signer);

/** The step's result for a label. Only a verified AI label has a probability. */
export function originResult(label: OriginLabel, ms: number): TestResult {
  const base = { id: "origin", source: "real", status: "done", ms } as const;
  const nothing = (finding: string): TestResult => ({ ...base, probability: null, sign: "none", finding });
  if (label.status === "none") return nothing(originWords.none);
  if (label.status === "unreadable") return nothing(originWords.unreadable);

  const verified = labelVerified(label);
  if (label.source === "ai") {
    if (verified) {
      const probability = ORIGIN.verifiedAiProbability;
      const finding = label.signer ? withSigner(originWords.aiSigned, label.signer) : originWords.aiSignedNoName;
      return { ...base, probability, sign: signFor(probability), finding };
    }
    // A changed file is the most useful thing to say; a bad signature or an unknown signer both mean we cannot
    // confirm who signed it.
    return nothing(label.hashesMatch ? originWords.aiUnconfirmed : originWords.aiChanged);
  }
  if (!verified) return nothing(originWords.unconfirmed);
  if (!label.signer) return nothing(originWords.notAiNoName);
  return nothing(withSigner(label.source === "camera" ? originWords.camera : originWords.notAi, label.signer));
}

/** The origin test for one file. A reader that fails gives "could not read", which changes nothing. */
export function originRunner(file: Blob, read: LabelReader): Runner {
  return async (signal) => {
    const started = performance.now();
    let label: OriginLabel;
    try {
      label = await read(file, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      label = { status: "unreadable" };
    }
    return originResult(label, Math.round(performance.now() - started));
  };
}

// ---------------------------------------------------------------------------------------------
// Reading the C2PA library's answer (its ManifestStore JSON). Pure, so it is tested on a real file's answer.

/**
 * The 16 bytes that open every embedded C2PA manifest store: the JUMBF type "c2pa" UUID
 * (63327061-0011-0010-8000-00AA00389B71). JPEG, PNG, WebP, MP4 and the other formats all carry the store as JUMBF.
 */
const C2PA_JUMBF_UUID = new Uint8Array([
  0x63, 0x32, 0x70, 0x61, 0x00, 0x11, 0x00, 0x10, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71,
]);

/**
 * Whether the bytes hold an embedded C2PA manifest store. Only used to skip loading the C2PA library for the many
 * files with no label: a false "yes" just runs the library, which then finds nothing. It never decides anything.
 */
export function hasC2paStore(bytes: Uint8Array): boolean {
  const first = C2PA_JUMBF_UUID[0] as number;
  for (let at = bytes.indexOf(first); at !== -1 && at <= bytes.length - C2PA_JUMBF_UUID.length; at = bytes.indexOf(first, at + 1)) {
    let same = true;
    for (let i = 1; i < C2PA_JUMBF_UUID.length; i++) {
      if (bytes[at + i] !== C2PA_JUMBF_UUID[i]) {
        same = false;
        break;
      }
    }
    if (same) return true;
  }
  return false;
}

const IPTC_SOURCE = /^https?:\/\/cv\.iptc\.org\/newscodes\/digitalsourcetype\/([A-Za-z]+)$/;
/** Rule 2: the label says AI. */
const AI_SOURCES = new Set(["trainedAlgorithmicMedia", "compositeWithTrainedAlgorithmicMedia"]);
/** Made with a camera or other recording device. */
const CAMERA_SOURCES = new Set(["digitalCapture", "computationalCapture"]);

/** Hard bindings: the hashes that tie the label to the file's bytes. One must match. */
const HASH_MATCHES = ["assertion.dataHash.match", "assertion.bmffHash.match", "assertion.boxesHash.match", "assertion.collectionHash.match"];

interface StatusEntry {
  code?: unknown;
}

const codesOf = (list: unknown): string[] =>
  Array.isArray(list) ? list.map((e: StatusEntry) => (typeof e?.code === "string" ? e.code : "")).filter(Boolean) : [];

/** Every digitalSourceType the active manifest states, on its actions or on any of its assertions. */
function sourceTypes(manifest: Record<string, unknown>): string[] {
  const out: string[] = [];
  const assertions = Array.isArray(manifest.assertions) ? manifest.assertions : [];
  for (const assertion of assertions as { label?: unknown; data?: unknown }[]) {
    const data = assertion?.data as Record<string, unknown> | undefined;
    if (!data || typeof data !== "object") continue;
    if (typeof data.digitalSourceType === "string") out.push(data.digitalSourceType);
    const actions = Array.isArray(data.actions) ? data.actions : [];
    for (const action of actions as Record<string, unknown>[]) {
      if (action && typeof action.digitalSourceType === "string") out.push(action.digitalSourceType);
    }
  }
  return out;
}

function sourceOf(manifest: Record<string, unknown>): OriginSource {
  const names = sourceTypes(manifest).map((url) => IPTC_SOURCE.exec(url.trim())?.[1] ?? "");
  if (names.some((n) => AI_SOURCES.has(n))) return "ai";
  if (names.some((n) => CAMERA_SOURCES.has(n))) return "camera";
  return "other";
}

/** The signer's organisation as plain text: letters, digits, spaces and . , & ' ( ) -, at most 60 characters. */
export function plainSigner(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const plain = value
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} .,&'()-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
  return plain === "" ? null : plain;
}

/**
 * Reads the three checks and what the label says from the C2PA library's ManifestStore (c2pa-rs's JSON, which
 * @contentauth/c2pa-web returns). Only the active manifest counts: it is the claim about this file.
 * - (a) signatureValid: "claimSignature.validated", and no failure outside the hash and credential groups.
 * - (b) hashesMatch: a hard-binding hash matched, and no "assertion." failure.
 * - (c) trusted: "signingCredential.trusted", no "signingCredential." failure, and the library's own verdict is
 *   "Trusted" (valid and trusted), which it gives only with trust checking on and our anchors loaded.
 */
export function labelFromStore(store: unknown): OriginLabel {
  const s = (store ?? {}) as Record<string, unknown>;
  const manifests = (s.manifests ?? {}) as Record<string, Record<string, unknown>>;
  const active = typeof s.active_manifest === "string" ? manifests[s.active_manifest] : undefined;
  if (!active) return { status: "unreadable" };

  const results = ((s.validation_results ?? {}) as Record<string, unknown>).activeManifest as Record<string, unknown> | undefined;
  const success = codesOf(results?.success);
  const failure = codesOf(results?.failure);
  const hashFailure = failure.some((c) => c.startsWith("assertion."));
  const credentialFailure = failure.some((c) => c.startsWith("signingCredential."));
  const otherFailure = failure.some((c) => !c.startsWith("assertion.") && !c.startsWith("signingCredential."));

  const signatureInfo = (active.signature_info ?? {}) as Record<string, unknown>;
  return {
    status: "read",
    signatureValid: success.includes("claimSignature.validated") && !otherFailure,
    hashesMatch: success.some((c) => HASH_MATCHES.includes(c)) && !hashFailure,
    trusted: success.includes("signingCredential.trusted") && !credentialFailure && s.validation_state === "Trusted",
    signer: plainSigner(signatureInfo.issuer),
    source: sourceOf(active),
  };
}
