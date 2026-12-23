import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FilesetResolver } from "@mediapipe/tasks-vision";
import { describe, expect, it } from "vitest";
import { MEDIAPIPE_FILES, ORT_FILES, engineFiles } from "./assets";

const root = fileURLToPath(new URL("../..", import.meta.url));
const require = createRequire(import.meta.url);
const ortDist = dirname(require.resolve("onnxruntime-web"));
const mediapipeWasm = dirname(require.resolve("@mediapipe/tasks-vision/wasm/vision_wasm_internal.js"));

/** The addresses the dev pages use (dev/photo.ts, dev/face.ts, dev/live.ts) and the folders dev/vite.config.ts serves them from. */
const DEV = {
  modelUrl: "/models/photo_model_int8.onnx",
  ortBase: "/ort/",
  mediapipeBase: "/mediapipe/",
  faceModelUrl: "/live-models/face_landmarker.task",
  handModelUrl: "/live-models/hand_landmarker.task",
};
const MOUNTS: [string, string][] = [
  ["/models/", join(root, "models")],
  ["/ort/", ortDist],
  ["/mediapipe/", mediapipeWasm],
  ["/live-models/", join(root, "dev/models")],
];

function localFile(url: string): string {
  const mount = MOUNTS.find(([prefix]) => url.startsWith(prefix));
  if (!mount) throw new Error(`No folder serves ${url}`);
  return join(mount[1], url.slice(mount[0].length));
}

const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

describe("engineFiles", () => {
  it("lists exactly the engine files headless Chromium fetched on the dev pages", () => {
    // photo.html (WASM and WebGPU), face.html (GPU and CPU delegates) and live.html, 22 December 2026.
    expect(engineFiles(DEV)).toEqual([
      "/models/photo_model_int8.onnx",
      "/ort/ort-wasm-simd-threaded.jsep.mjs",
      "/ort/ort-wasm-simd-threaded.jsep.wasm",
      "/mediapipe/vision_wasm_internal.js",
      "/mediapipe/vision_wasm_internal.wasm",
      "/live-models/face_landmarker.task",
      "/live-models/hand_landmarker.task",
    ]);
  });

  it("names onnxruntime-web and MediaPipe files that exist in node_modules", () => {
    const fromPackages = engineFiles(DEV).filter((url) => url.startsWith("/ort/") || url.startsWith("/mediapipe/"));
    expect(fromPackages).toHaveLength(ORT_FILES.length + MEDIAPIPE_FILES.length);
    for (const url of fromPackages) expect(isFile(localFile(url)), url).toBe(true);
  });

  // dev/models/ and models/ are never in git (CLAUDE.md section 7), so a fresh clone skips these two.
  it.skipIf(!existsSync(join(root, "dev/models")))("names .task files that exist in dev/models", () => {
    for (const url of [DEV.faceModelUrl, DEV.handModelUrl]) {
      expect(engineFiles(DEV)).toContain(url);
      expect(isFile(localFile(url)), url).toBe(true);
    }
  });

  it.skipIf(!existsSync(join(root, "models")))("names a photo model that exists in models/", () => {
    expect(isFile(localFile(engineFiles(DEV)[0] as string))).toBe(true);
  });

  it("names every runtime file onnxruntime-web's browser bundle asks for, and no other", () => {
    // In a browser, import "onnxruntime-web" loads exports["."].import.default. Its file names say what it fetches.
    const pkg = JSON.parse(readFileSync(join(ortDist, "..", "package.json"), "utf8")) as {
      exports: { ".": { import: { default: string } } };
    };
    const bundle = readFileSync(join(ortDist, "..", pkg.exports["."].import.default), "utf8");
    const named = new Set(bundle.match(/ort-wasm-simd-threaded[\w.]*?\.(?:mjs|wasm)\b/g));
    expect([...named].sort()).toEqual([...ORT_FILES].sort());
    // The .mjs it imports fetches only the .wasm listed here.
    const glue = readFileSync(join(ortDist, ORT_FILES[0]), "utf8");
    expect([...new Set(glue.match(/ort-wasm[\w.-]*?\.(?:mjs|wasm)\b/g))]).toEqual([ORT_FILES[1]]);
  });

  it("names the MediaPipe files that FilesetResolver gives FaceFinder and LiveTracker", async () => {
    for (const base of ["/mediapipe/", "/mediapipe", "/mediapipe//", "https://cdn.example.test/mp/"]) {
      // FaceFinder and LiveTracker pass the folder with any trailing "/" removed.
      const fileset = await FilesetResolver.forVisionTasks(base.replace(/\/+$/, ""));
      const listed = engineFiles({ ...DEV, mediapipeBase: base });
      expect(listed).toContain(fileset.wasmLoaderPath);
      expect(listed).toContain(fileset.wasmBinaryPath);
      expect(listed.filter((url) => url.includes("vision_wasm"))).toEqual([fileset.wasmLoaderPath, fileset.wasmBinaryPath]);
    }
  });

  it("works with full addresses, such as files on another site", () => {
    const files = engineFiles({
      modelUrl: "https://dfd.example.test/models/photo_model_int8.onnx",
      ortBase: "https://cdn.example.test/ort/",
      mediapipeBase: "https://cdn.example.test/mediapipe",
      faceModelUrl: "https://dfd.example.test/live/face_landmarker.task",
      handModelUrl: "https://dfd.example.test/live/hand_landmarker.task",
    });
    expect(files).toContain("https://cdn.example.test/ort/ort-wasm-simd-threaded.jsep.wasm");
    expect(files).toContain("https://cdn.example.test/mediapipe/vision_wasm_internal.wasm");
    expect(files).toHaveLength(7);
  });

  it("refuses an onnxruntime-web folder without a final /, which onnxruntime-web would get wrong", () => {
    expect(() => engineFiles({ ...DEV, ortBase: "/ort" })).toThrow(/must end in "\/"/);
  });

  it("lists each address once", () => {
    const files = engineFiles({ ...DEV, handModelUrl: DEV.faceModelUrl });
    expect(files).toHaveLength(6);
    expect(new Set(files).size).toBe(files.length);
  });
});

describe("engineFiles with the origin test's files", () => {
  const c2pa = { ...DEV, c2paWasmUrl: "/c2pa/c2pa_bg.wasm", c2paTrustUrl: "/c2pa/c2pa-trust-list.pem" };

  it("adds the C2PA WASM and the trust list after the other files, once each", () => {
    expect(engineFiles(c2pa).slice(-2)).toEqual(["/c2pa/c2pa_bg.wasm", "/c2pa/c2pa-trust-list.pem"]);
    expect(engineFiles({ ...c2pa, c2paTrustUrl: c2pa.c2paWasmUrl }).filter((f) => f === c2pa.c2paWasmUrl)).toHaveLength(1);
  });

  it("names files that exist: the WASM in @contentauth/c2pa-web and the trust list in the engine", () => {
    const wasm = fileURLToPath(import.meta.resolve("@contentauth/c2pa-web/resources/c2pa.wasm"));
    expect(isFile(wasm)).toBe(true);
    const pem = readFileSync(join(root, "engine/src/checks/c2pa-trust-list.pem"), "utf8");
    expect(pem.match(/-----BEGIN CERTIFICATE-----/g)).toHaveLength(38);
    expect(pem).toContain("CN=Google C2PA Root CA G3");
  });
});

