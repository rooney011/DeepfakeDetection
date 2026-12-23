// Where this site serves the engine's own files. web/scripts/copy-engine-files.mjs puts them there before
// `next dev` and `next build`. Pass these to PhotoModel.load, FaceFinder.create, LiveTracker.create and c2paLabelReader.
import type { EngineFileBase } from "@dfd/engine";

export const ENGINE_FILES: EngineFileBase = {
  modelUrl: "/engine-files/photo_model_int8.onnx",
  ortBase: "/engine-files/ort/",
  mediapipeBase: "/engine-files/mediapipe",
  faceModelUrl: "/engine-files/face_landmarker.task",
  handModelUrl: "/engine-files/hand_landmarker.task",
  // The origin test (C2PA label): the library's WASM and our trust list snapshot. Pass to c2paLabelReader.
  c2paWasmUrl: "/engine-files/c2pa/c2pa_bg.wasm",
  c2paTrustUrl: "/engine-files/c2pa/c2pa-trust-list.pem",
};
