import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(__dirname, "..");
const repoRoot = resolve(webRoot, "..");

function copyDirMatching(srcDir, dstDir, filterFn) {
  if (!existsSync(srcDir)) return 0;
  mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const name of readdirSync(srcDir)) {
    if (!filterFn(name)) continue;
    copyFileSync(join(srcDir, name), join(dstDir, name));
    count += 1;
  }
  return count;
}

const ortDist = existsSync(join(repoRoot, "node_modules/onnxruntime-web/dist"))
  ? join(repoRoot, "node_modules/onnxruntime-web/dist")
  : join(webRoot, "node_modules/onnxruntime-web/dist");

const ortCount = copyDirMatching(
  ortDist,
  join(webRoot, "public/ort"),
  (name) => name.startsWith("ort-wasm") && (name.endsWith(".wasm") || name.endsWith(".mjs")),
);

const mpWasm = existsSync(join(repoRoot, "node_modules/@mediapipe/tasks-vision/wasm"))
  ? join(repoRoot, "node_modules/@mediapipe/tasks-vision/wasm")
  : join(webRoot, "node_modules/@mediapipe/tasks-vision/wasm");

const mpCount = copyDirMatching(
  mpWasm,
  join(webRoot, "public/mediapipe/wasm"),
  (name) => name.endsWith(".wasm") || name.endsWith(".js"),
);

const modelSrc = join(repoRoot, "models/photo_model_int8.onnx");
const modelDstDir = join(webRoot, "public/models");
if (existsSync(modelSrc)) {
  mkdirSync(modelDstDir, { recursive: true });
  copyFileSync(modelSrc, join(modelDstDir, "photo_model_int8.onnx"));
  console.log("[copy-assets] Copied photo_model_int8.onnx to web/public/models/");
} else {
  console.log(
    "[copy-assets] Note: models/photo_model_int8.onnx not found yet; place it in models/ to enable real browser inference.",
  );
}

console.log(`[copy-assets] Copied ${ortCount} ORT files and ${mpCount} MediaPipe WASM files.`);
