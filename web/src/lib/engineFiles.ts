// Where this site serves the engine's own files. web/scripts/copy-engine-files.mjs puts them there before
// `next dev` and `next build`. Pass these to PhotoModel.load, FaceFinder.create and LiveTracker.create.
import type { EngineFileBase } from "@dfd/engine";

export const ENGINE_FILES: EngineFileBase = {
  modelUrl: "/engine-files/photo_model_int8.onnx",
  ortBase: "/engine-files/ort/",
  mediapipeBase: "/engine-files/mediapipe",
  faceModelUrl: "/engine-files/face_landmarker.task",
  handModelUrl: "/engine-files/hand_landmarker.task",
};
