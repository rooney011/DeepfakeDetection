// Copies the engine's own files into web/public/engine-files/ before `next dev` and `next build`, so the site serves
// them itself (docs/ENGINE.md, "Files the site must serve"). Those files are not in git: the photo model comes from
// models/ (Vishal), the .task files from dev/models/, the C2PA trust list from engine/src/checks/, the rest from node_modules.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(web, "..");
const out = join(web, "public", "engine-files");

const copies = [
  [join(root, "models", "photo_model_int8.onnx"), join(out, "photo_model_int8.onnx")],
  [join(root, "dev", "models", "face_landmarker.task"), join(out, "face_landmarker.task")],
  [join(root, "dev", "models", "hand_landmarker.task"), join(out, "hand_landmarker.task")],
  ...["ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"].map((f) => [
    join(root, "node_modules", "onnxruntime-web", "dist", f),
    join(out, "ort", f),
  ]),
  // The origin test: the C2PA library's WASM (from @contentauth/c2pa-web) and our trust list snapshot (in git).
  [join(root, "node_modules", "@contentauth", "c2pa-web", "dist", "resources", "c2pa_bg.wasm"), join(out, "c2pa", "c2pa_bg.wasm")],
  [join(root, "engine", "src", "checks", "c2pa-trust-list.pem"), join(out, "c2pa", "c2pa-trust-list.pem")],
  ...["vision_wasm_internal.js", "vision_wasm_internal.wasm"].map((f) => [
    join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm", f),
    join(out, "mediapipe", f),
  ]),
];

let missing = 0;
for (const [from, to] of copies) {
  if (!existsSync(from)) {
    console.warn(`engine-files: missing ${from}`);
    missing++;
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}
console.log(`engine-files: copied ${copies.length - missing} of ${copies.length} into web/public/engine-files`);
if (missing) console.warn("engine-files: the checks that need the missing files will not start. See docs/ENGINE.md.");
