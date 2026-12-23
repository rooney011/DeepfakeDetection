import type { Kind, TestId, TestResult } from "@dfd/contract";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { type AgentInput, runAgent } from "../agent";
import { decide, manipulatedCause } from "../answer";
import { FORBIDDEN, result } from "../testing";
import { ORIGIN } from "../thresholds";
import { originWords, reasonText } from "../words";
import { c2paSettings } from "./c2pa-reader";
import {
  type LabelReader,
  type OriginLabel,
  hasC2paStore,
  labelFromStore,
  labelVerified,
  originResult,
  originRunner,
  plainSigner,
} from "./origin";

// ---------------------------------------------------------------------------------------------
// Labels a fake reader can return: one per branch of the rules in origin.ts.

const read = (extra: Partial<Extract<OriginLabel, { status: "read" }>> = {}): OriginLabel => ({
  status: "read",
  signatureValid: true,
  hashesMatch: true,
  trusted: true,
  signer: "Google LLC",
  source: "ai",
  ...extra,
});

const LABELS = {
  verifiedAi: read(),
  badSignature: read({ signatureValid: false }),
  changed: read({ hashesMatch: false }),
  untrusted: read({ trusted: false }),
  camera: read({ source: "camera", signer: "Example Camera Co" }),
  other: read({ source: "other" }),
  none: { status: "none" } as OriginLabel,
  unreadable: { status: "unreadable" } as OriginLabel,
};

const SIGNED_REASON = "This file carries a signed label from its maker saying it was made with AI.";

describe("originResult", () => {
  it("gives a verified AI label a strong sign and names the signer", () => {
    const r = originResult(LABELS.verifiedAi, 5);
    expect(r).toMatchObject({ id: "origin", source: "real", status: "done", probability: ORIGIN.verifiedAiProbability });
    expect(r.sign).toBe("strong_fake");
    expect(r.finding).toBe("The file's own label, signed by Google LLC, says it was made with AI.");
  });

  it("still decides without a signer name, with a sentence that names nobody", () => {
    const r = originResult(read({ signer: null }), 5);
    expect(r.probability).toBe(ORIGIN.verifiedAiProbability);
    expect(r.finding).toBe(originWords.aiSignedNoName);
  });

  it("gives every other label no probability and no sign, and says which check failed", () => {
    const cases: [OriginLabel, string][] = [
      [LABELS.badSignature, originWords.aiUnconfirmed],
      [LABELS.untrusted, originWords.aiUnconfirmed],
      [LABELS.changed, originWords.aiChanged],
      [read({ hashesMatch: false, trusted: false }), originWords.aiChanged],
      [LABELS.camera, "The file's own label, signed by Example Camera Co, says it came from a camera."],
      [LABELS.other, "The file's own label, signed by Google LLC, does not say it was made with AI."],
      [read({ source: "other", signer: null }), originWords.notAiNoName],
      [read({ source: "camera", trusted: false }), originWords.unconfirmed],
      [read({ source: "other", hashesMatch: false }), originWords.unconfirmed],
      [LABELS.none, originWords.none],
      [LABELS.unreadable, originWords.unreadable],
    ];
    for (const [label, finding] of cases) {
      const r = originResult(label, 1);
      expect(r, finding).toMatchObject({ status: "done", probability: null, sign: "none", finding });
    }
  });

  it("says the file was changed, and that we could not confirm the signer, in the words the team asked for", () => {
    expect(originWords.aiChanged).toMatch(/but the file was changed after it was signed\.$/);
    expect(originWords.aiUnconfirmed).toMatch(/but we could not confirm who signed it\.$/);
  });

  it("never says real, genuine or authentic, and never calls the label proof", () => {
    for (const sentence of [...Object.values(originWords), SIGNED_REASON]) {
      expect(sentence).not.toMatch(FORBIDDEN);
      expect(sentence).not.toMatch(/\bproof|proves?\b/i);
    }
  });
});

describe("originRunner", () => {
  it("turns a reader that fails into 'could not read', which changes nothing", async () => {
    const r = await originRunner(new Blob(["x"]), async () => {
      throw new Error("broken");
    })();
    expect(r).toMatchObject({ status: "done", probability: null, sign: "none", finding: originWords.unreadable });
  });

  it("passes the stop on when the check was stopped", async () => {
    const stop = new AbortController();
    stop.abort(new Error("Stopped."));
    const reader: LabelReader = async (_file, signal) => {
      signal?.throwIfAborted();
      return LABELS.verifiedAi;
    };
    await expect(originRunner(new Blob(["x"]), reader)(stop.signal)).rejects.toThrow("Stopped.");
  });
});

// ---------------------------------------------------------------------------------------------
// The answer rules with a fake reader (team decision, 23 Dec).

const fakeReader = (label: OriginLabel): LabelReader => async () => label;
const runner = (r: TestResult) => vi.fn(async () => r);
const testsRun = (steps: { test: TestId; result: TestResult }[]) =>
  steps.filter((s) => s.result.status !== "skipped").map((s) => s.test);

function photoInput(label: OriginLabel | null, photo: number, stability: number, extra: Partial<AgentInput> = {}): AgentInput {
  const runners: AgentInput["runners"] = {
    quality: runner(result("quality", null)),
    photo: runner(result("photo", photo)),
    stability: runner(result("stability", stability)),
  };
  if (label) runners.origin = originRunner(new Blob(["photo"]), fakeReader(label));
  return {
    kind: "photo", consent: false, hasFace: false, sha256: "abc", runners, id: "r", createdAt: "2026-12-23T00:00:00.000Z",
    ...extra,
  };
}

function videoInput(label: OriginLabel | null, consent: boolean) {
  const faceSwap = runner(result("face_swap", 0.2));
  const voice = runner(result("voice", 0.05));
  const runners: AgentInput["runners"] = { face_swap: faceSwap, voice };
  if (label) runners.origin = originRunner(new Blob(["video"]), fakeReader(label));
  const input: AgentInput = {
    kind: "video", consent, hasFace: true, sha256: "abc", runners, id: "r", createdAt: "2026-12-23T00:00:00.000Z",
  };
  return { input, faceSwap, voice };
}

describe("a verified AI-made label decides alone", () => {
  it("on a photo: likely_manipulated right after the quality check, before the photo test", async () => {
    const input = photoInput(LABELS.verifiedAi, 0.02, 0.02);
    const report = await runAgent(input);
    expect(report.answer).toBe("likely_manipulated");
    expect(report.reason).toBe(SIGNED_REASON);
    expect(report.reason).not.toMatch(/second test/);
    expect(report.manipulation).toBe("ai_made_image");
    expect(testsRun(report.steps)).toEqual(["quality", "origin"]);
    expect(input.runners.photo).not.toHaveBeenCalled();
    expect(report.steps[1]?.result.finding).toBe("The file's own label, signed by Google LLC, says it was made with AI.");
    expect(report.likelihood).toBeCloseTo(ORIGIN.verifiedAiProbability, 10);
  });

  for (const consent of [true, false]) {
    it(`on a video, with consent ${consent}: nothing is sent to the server`, async () => {
      const { input, faceSwap, voice } = videoInput(LABELS.verifiedAi, consent);
      const report = await runAgent(input);
      expect(report.answer).toBe("likely_manipulated");
      expect(report.reason).toBe(SIGNED_REASON);
      expect(testsRun(report.steps)).toEqual(["origin"]);
      expect(faceSwap).not.toHaveBeenCalled();
      expect(voice).not.toHaveBeenCalled();
    });
  }

  it("runs before the server tests even when it finds nothing", async () => {
    const { input } = videoInput(LABELS.none, true);
    const report = await runAgent(input);
    expect(testsRun(report.steps)[0]).toBe("origin");
  });
});

describe("every other label decides nothing", () => {
  const failing: [string, OriginLabel][] = [
    ["a bad signature", LABELS.badSignature],
    ["a changed file", LABELS.changed],
    ["an unknown signer", LABELS.untrusted],
    ["a camera label", LABELS.camera],
    ["a label that does not say AI", LABELS.other],
    ["no label", LABELS.none],
    ["an unreadable label", LABELS.unreadable],
  ];

  // The five photo answers of today, without the origin test.
  const photos: [string, number, number][] = [
    ["a clear photo", 0.05, 0.05],
    ["an AI photo whose sign held", 0.96, 0.93],
    ["an AI photo whose sign broke", 0.96, 0.3],
    ["an unclear photo", 0.5, 0.5],
    ["a weak sign", 0.7, 0.7],
  ];

  for (const [what, label] of failing) {
    it(`${what}: the photo answers stay the same`, async () => {
      expect(labelVerified(label) && label.status === "read" && label.source === "ai").toBe(false);
      for (const [, photo, stability] of photos) {
        const without = await runAgent(photoInput(null, photo, stability));
        const withLabel = await runAgent(photoInput(label, photo, stability));
        expect(withLabel.answer).toBe(without.answer);
        expect(withLabel.likelihood).toBeCloseTo(without.likelihood, 10);
        expect(withLabel.reason).toBe(without.reason);
      }
    });

    for (const consent of [true, false]) {
      it(`${what}: a video's answer stays the same (consent ${consent})`, async () => {
        const without = await runAgent(videoInput(null, consent).input);
        const withLabel = await runAgent(videoInput(label, consent).input);
        expect(withLabel.answer).toBe(without.answer);
        expect(withLabel.reason).toBe(without.reason);
      });
    }
  }

  it("an AI label that fails a check is not a strong sign: a strong photo sign still needs the stability test", async () => {
    const report = await runAgent(photoInput(LABELS.untrusted, 0.96, 0.3));
    expect(report.answer).toBe("inconclusive");
    const origin = report.steps.find((s) => s.test === "origin");
    expect(origin?.result).toMatchObject({ probability: null, sign: "none", finding: originWords.aiUnconfirmed });
  });

  it("with no label, photo and live checks keep their second-test rule", () => {
    const none = originResult(LABELS.none, 1);
    expect(manipulatedCause([none, result("photo", 0.97)], "photo")).toBeNull();
    expect(manipulatedCause([none, result("photo", 0.97), result("stability", 0.95)], "photo")).toBe("confirmed");
    expect(manipulatedCause([result("live_turn", 0.97)], "live")).toBeNull();
  });

  it("a strong origin result decides only for photos and videos", () => {
    const strong = originResult(LABELS.verifiedAi, 1);
    for (const kind of ["photo", "video"] as Kind[]) expect(manipulatedCause([strong], kind)).toBe("signed_label");
    for (const kind of ["voice", "live"] as Kind[]) expect(manipulatedCause([strong], kind)).toBeNull();
  });

  it("the reason for a signed label never claims that a second test agreed", () => {
    const d = decide({
      kind: "photo", results: [originResult(LABELS.verifiedAi, 1)], refused: [], notReached: [], hasFace: false,
      consent: false, timedOut: false,
    });
    expect(d.cause).toBe("signed_label");
    expect(reasonText(d.cause, "photo", "ai_made_image")).toBe(SIGNED_REASON);
  });
});

// ---------------------------------------------------------------------------------------------
// Reading the C2PA library's answer.

/** Trimmed from the library's real answer for backup/unknown/gemini_generated_video_9b809940.mp4 (23 Dec). */
function geminiStore(changes: { success?: string[]; failure?: string[]; state?: string; sources?: string[]; issuer?: unknown } = {}) {
  const ai = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";
  const sources = changes.sources ?? [ai, ai];
  return {
    active_manifest: "urn:c2pa:1b12a87c",
    manifests: {
      "urn:c2pa:1b12a87c": {
        signature_info: { alg: "Es256", issuer: changes.issuer ?? "Google LLC", common_name: "Google Media Processing Services" },
        assertions: [
          {
            label: "c2pa.actions.v2",
            data: {
              actions: [
                { action: "c2pa.opened", description: "Opened by Google Generative AI." },
                ...sources.map((s) => ({ action: "c2pa.edited", digitalSourceType: s })),
              ],
            },
          },
          { label: "c2pa.hash.bmff.v3", data: { alg: "sha256", name: "BMFF file hash" } },
        ],
      },
    },
    validation_results: {
      activeManifest: {
        success: (changes.success ?? [
          "timeStamp.validated", "signingCredential.trusted", "claimSignature.insideValidity", "claimSignature.validated",
          "assertion.hashedURI.match", "assertion.bmffHash.match",
        ]).map((code) => ({ code })),
        informational: [{ code: "timeStamp.untrusted" }],
        failure: (changes.failure ?? []).map((code) => ({ code })),
      },
    },
    validation_state: changes.state ?? "Trusted",
  };
}

describe("labelFromStore", () => {
  it("reads the Gemini video's label as verified, AI-made, signed by Google LLC", () => {
    expect(labelFromStore(geminiStore())).toEqual(read());
  });

  it("an unknown signer is not trusted", () => {
    const store = geminiStore({
      success: ["claimSignature.validated", "assertion.bmffHash.match"],
      failure: ["signingCredential.untrusted"],
      state: "Valid",
    });
    expect(labelFromStore(store)).toMatchObject({ trusted: false, signatureValid: true, hashesMatch: true });
  });

  it("a changed file does not match its hashes", () => {
    const store = geminiStore({
      success: ["signingCredential.trusted", "claimSignature.validated", "assertion.hashedURI.match"],
      failure: ["assertion.bmffHash.mismatch"],
      state: "Invalid",
    });
    expect(labelFromStore(store)).toMatchObject({ hashesMatch: false, signatureValid: true });
  });

  it("a bad signature fails (a)", () => {
    const store = geminiStore({
      success: ["signingCredential.trusted", "assertion.bmffHash.match"],
      failure: ["claimSignature.mismatch"],
      state: "Invalid",
    });
    expect(labelFromStore(store)).toMatchObject({ signatureValid: false });
    expect(labelVerified(labelFromStore(store))).toBe(false);
  });

  it("needs the library's own Trusted verdict as well as the codes", () => {
    expect(labelFromStore(geminiStore({ state: "Valid" }))).toMatchObject({ trusted: false });
  });

  it("needs a hard-binding hash that matched", () => {
    expect(labelFromStore(geminiStore({ success: ["signingCredential.trusted", "claimSignature.validated"] }))).toMatchObject({
      hashesMatch: false,
    });
  });

  it("reads what the label says about the source", () => {
    const iptc = (name: string) => `http://cv.iptc.org/newscodes/digitalsourcetype/${name}`;
    const source = (sources: string[]) => (labelFromStore(geminiStore({ sources })) as { source: string }).source;
    expect(source([iptc("compositeWithTrainedAlgorithmicMedia")])).toBe("ai");
    expect(source(["https://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"])).toBe("ai");
    expect(source([iptc("digitalCapture"), iptc("compositeWithTrainedAlgorithmicMedia")])).toBe("ai");
    expect(source([iptc("digitalCapture")])).toBe("camera");
    expect(source([iptc("computationalCapture")])).toBe("camera");
    expect(source([iptc("algorithmicMedia")])).toBe("other");
    expect(source(["trainedAlgorithmicMedia"])).toBe("other");
    expect(source([])).toBe("other");
  });

  it("gives 'could not read' when there is no active manifest", () => {
    expect(labelFromStore({})).toEqual({ status: "unreadable" });
    expect(labelFromStore(null)).toEqual({ status: "unreadable" });
  });

  it("keeps the signer's name as plain text", () => {
    expect(plainSigner("Google LLC")).toBe("Google LLC");
    expect(plainSigner("  Evil <b>Corp</b>\u0000\n")).toBe("Evil b Corp b");
    expect(plainSigner("x".repeat(100))).toHaveLength(60);
    expect(plainSigner("<>")).toBeNull();
    expect(plainSigner(42)).toBeNull();
  });
});

describe("hasC2paStore", () => {
  const uuid = [0x63, 0x32, 0x70, 0x61, 0x00, 0x11, 0x00, 0x10, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71];
  it("finds the C2PA store's JUMBF UUID anywhere, and nothing else", () => {
    expect(hasC2paStore(new Uint8Array([1, 2, ...uuid, 3]))).toBe(true);
    expect(hasC2paStore(new Uint8Array([1, 2, 0x63, ...uuid]))).toBe(true);
    expect(hasC2paStore(new Uint8Array([1, ...uuid.slice(0, 15)]))).toBe(false);
    expect(hasC2paStore(new TextEncoder().encode("c2pa c2pa c2pa"))).toBe(false);
    expect(hasC2paStore(new Uint8Array(0))).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// The real library (the same WASM the site serves) on the real Gemini video, with the trust list we ship.
// backup/ is not in git, so a fresh clone skips this.

const GEMINI = fileURLToPath(new URL("../../../backup/unknown/gemini_generated_video_9b809940.mp4", import.meta.url));
const TRUST_LIST = fileURLToPath(new URL("./c2pa-trust-list.pem", import.meta.url));

describe.skipIf(!existsSync(GEMINI))("the C2PA library on the Gemini video", () => {
  async function readWithLibrary(bytes: Uint8Array, anchors: string): Promise<OriginLabel> {
    const { initSync, WasmReader } = await import("@contentauth/c2pa-wasm");
    const { Context } = await import("@contentauth/c2pa-web");
    const wasm = fileURLToPath(import.meta.resolve("@contentauth/c2pa-web/resources/c2pa.wasm"));
    initSync({ module: readFileSync(wasm) });
    const settings = await new Context(c2paSettings(anchors)).toJson();
    const reader = await WasmReader.fromBytes("video/mp4", bytes, settings);
    try {
      return labelFromStore(reader.manifestStore());
    } finally {
      reader.free();
    }
  }

  const original = () => new Uint8Array(readFileSync(GEMINI));
  const trustList = () => readFileSync(TRUST_LIST, "utf8");

  it("verifies it: signature, hashes, Google's root on our trust list, and an AI source", async () => {
    const bytes = original();
    expect(hasC2paStore(bytes)).toBe(true);
    const label = await readWithLibrary(bytes, trustList());
    expect(label).toEqual(read());
    expect(originResult(label, 1).finding).toBe("The file's own label, signed by Google LLC, says it was made with AI.");
  });

  it("a copy with a few bytes changed in its media data is not verified, and the finding says it was changed", async () => {
    const bytes = original();
    const middle = Math.floor(bytes.length * 0.6); // inside mdat, which starts at about 20% of the file
    for (let i = 0; i < 4; i++) bytes[middle + i] = (bytes[middle + i] as number) ^ 0xff;
    const label = await readWithLibrary(bytes, trustList());
    // The library's verdict is then "Invalid", so trusted is false too; the finding names the change, the most useful fact.
    expect(label).toMatchObject({ status: "read", hashesMatch: false, signatureValid: true, source: "ai" });
    expect(originResult(label, 1)).toMatchObject({ probability: null, finding: originWords.aiChanged });
  });

  it("without Google's root among the anchors, the signer is not trusted", async () => {
    const pems = trustList().match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
    const notGoogle = pems.filter((pem) => {
      const der = Buffer.from(pem.replace(/-----[A-Z ]+-----|\s/g, ""), "base64");
      return !der.includes(Buffer.from("Google"));
    });
    expect(notGoogle.length).toBeGreaterThan(20);
    const label = await readWithLibrary(original(), notGoogle.join("\n"));
    expect(label).toMatchObject({ status: "read", trusted: false, hashesMatch: true, signatureValid: true });
    expect(originResult(label, 1)).toMatchObject({ probability: null, finding: originWords.aiUnconfirmed });
  });
});
