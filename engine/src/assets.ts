// The engine's own files that a phone must already have for a check to run in airplane mode
// (CLAUDE.md section 4, feature 1: "A phone in airplane mode gives a full report"). A service worker on the web app's
// side precaches them. Pure: no imports, so a service worker can load this file on its own.
//
// Measured, not guessed: in headless Chromium on the dev pages (photo.html, face.html, live.html), these were the only
// engine files fetched, on the WASM and the WebGPU paths of onnxruntime-web 1.31.1 alike, and with MediaPipe's GPU
// and CPU delegates alike. The photo worker's threads load the same .mjs file again, so it adds no new address.
// assets.test.ts checks the names against the installed packages, so an upgrade that renames a file fails a test.
//
// Not in this list, because the bundler names them: the pages and their scripts, the photo worker's script, and the
// onnxruntime-web and MediaPipe code bundled into them. The service worker must precache those from the build output.

/** Where the page serves each engine file: the same values it passes to PhotoModel, FaceFinder and LiveTracker. */
export interface EngineFileBase {
  /** The photo model, as PhotoModel.load's modelUrl. For example "/models/photo_model_int8.onnx". */
  modelUrl: string;
  /** The onnxruntime-web folder, as PhotoModel.load's wasmPaths. Must end in "/". For example "/ort/". */
  ortBase: string;
  /** The MediaPipe folder, as wasmBase for FaceFinder.create and LiveTracker.create. For example "/mediapipe/". */
  mediapipeBase: string;
  /** face_landmarker.task, as FaceFinder.create's modelUrl and LiveTracker.create's faceModelUrl. */
  faceModelUrl: string;
  /** hand_landmarker.task, as LiveTracker.create's handModelUrl. */
  handModelUrl: string;
  /**
   * The C2PA library's WASM for the origin test, as c2paLabelReader's wasmUrl. Copy it from
   * node_modules/@contentauth/c2pa-web/dist/resources/c2pa_bg.wasm. Only pages that run the origin test give it.
   */
  c2paWasmUrl?: string;
  /** The trust list for the origin test, as c2paLabelReader's trustListUrl. Copy it from engine/src/checks/c2pa-trust-list.pem. */
  c2paTrustUrl?: string;
}

/**
 * The files onnxruntime-web 1.31.1 fetches from wasmPaths, for WebGPU and WASM alike: one build (JSEP) serves both.
 * Copy them from node_modules/onnxruntime-web/dist.
 */
export const ORT_FILES = ["ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"] as const;

/**
 * The files MediaPipe tasks-vision 1.5.0 fetches from wasmBase, for the face finder and the live tracker, on the GPU
 * and the CPU alike. Copy them from node_modules/@mediapipe/tasks-vision/wasm.
 */
export const MEDIAPIPE_FILES = ["vision_wasm_internal.js", "vision_wasm_internal.wasm"] as const;

/**
 * Every engine file a page must keep for airplane mode, as the browser asks for it: the photo model, the two
 * onnxruntime-web files, the two MediaPipe files, the face and hand .task files, and, when given, the origin test's
 * C2PA WASM and trust list. Each address appears once.
 *
 * The photo worker already keeps its own copy of the model (photo/fetch-model.ts, Cache API store "dfd-models"), so
 * a precached model is a second copy of about 24 MB. If the service worker answers the model's address from its own
 * cache, a re-tuned model reaches the phone only when the service worker updates.
 */
export function engineFiles(base: EngineFileBase): string[] {
  if (!base.ortBase.endsWith("/")) {
    // onnxruntime-web puts the file name straight after wasmPaths, so "/ort" would make it ask for "/ortort-wasm-...".
    throw new Error(`ortBase must end in "/", as PhotoModel's wasmPaths does: got "${base.ortBase}".`);
  }
  // FaceFinder and LiveTracker remove a trailing "/" from wasmBase, and MediaPipe then adds one before the file name.
  const mediapipe = base.mediapipeBase.replace(/\/+$/, "");
  const files = [
    base.modelUrl,
    ...ORT_FILES.map((file) => `${base.ortBase}${file}`),
    ...MEDIAPIPE_FILES.map((file) => `${mediapipe}/${file}`),
    base.faceModelUrl,
    base.handModelUrl,
    ...(base.c2paWasmUrl ? [base.c2paWasmUrl] : []),
    ...(base.c2paTrustUrl ? [base.c2paTrustUrl] : []),
  ];
  return [...new Set(files)];
}
