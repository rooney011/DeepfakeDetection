// Throwaway dev page for the face search and checkPhoto. Never part of the product.
// Imports from the engine's source files, because index.ts does not export these yet.
import { checkPhoto } from "../engine/src/checks/photo";
import { FaceFinder } from "../engine/src/face/finder";
import { PhotoModel } from "@dfd/engine";

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const status = $("status");
const lines = $("lines");
const report = $("report");

const t0 = performance.now();
// ?delegate=CPU or ?delegate=GPU picks one; by default the GPU is tried first.
const delegate = new URLSearchParams(location.search).get("delegate");
const finderPromise = FaceFinder.create({
  wasmBase: "/mediapipe/",
  modelUrl: "/live-models/face_landmarker.task",
  delegate: delegate === "CPU" || delegate === "GPU" ? delegate : undefined,
});
const finderMs = finderPromise.then(() => performance.now() - t0);
const modelPromise = PhotoModel.load({ modelUrl: "/models/photo_model_int8.onnx", wasmPaths: "/ort/" });
Promise.allSettled([finderPromise, finderMs, modelPromise]).then(([f, ms, m]) => {
  status.textContent =
    (f.status === "fulfilled" ? `Face finder ready on ${f.value.delegate} in ${Math.round((ms as PromiseFulfilledResult<number>).value)} ms. ` : `Face finder failed: ${f.reason}. `) +
    (m.status === "fulfilled" ? `Photo model ready on ${m.value.backend}.` : `Photo model failed: ${m.reason}.`);
});

/** Face search on one file: what it found and how long it took, decoding included. */
async function findIn(blob: Blob) {
  const finder = await finderPromise;
  const start = performance.now();
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  try {
    const found = await finder.find(bitmap);
    return { ...found, width: bitmap.width, height: bitmap.height, ms: Math.round(performance.now() - start) };
  } finally {
    bitmap.close();
  }
}

/**
 * The whole photo check. Without serverUrl it runs on the phone only, so a face means the face-swap test is
 * listed as skipped. With serverUrl, the caller agrees to send the photo there (dev only: use sample photos).
 */
async function check(blob: Blob, serverUrl?: string) {
  const start = performance.now();
  const server = serverUrl ? { baseUrl: serverUrl, consent: true } : undefined;
  const result = await checkPhoto({ file: blob, model: await modelPromise, finder: await finderPromise, server });
  return { report: result, ms: Math.round(performance.now() - start) };
}

/**
 * A big photo with one small face: the face of faceBlob (found by the finder, with a margin) pasted onto
 * background at faceWidth pixels wide, centred on (cx, cy) as shares of the background. JPEG 0.92.
 */
async function group(faceBlob: Blob, background: Blob, faceWidth: number, cx = 0.7, cy = 0.6): Promise<Blob> {
  const found = await findIn(faceBlob);
  const box = found.faces[0];
  if (!box) throw new Error("No face in the face photo.");
  const faceBitmap = await createImageBitmap(faceBlob, { imageOrientation: "from-image" });
  const bg = await createImageBitmap(background);
  const canvas = new OffscreenCanvas(bg.width, bg.height);
  const ctx = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
  ctx.drawImage(bg, 0, 0);
  const margin = 0.4;
  const sx = Math.max(0, box.x - box.w * margin), sy = Math.max(0, box.y - box.h * margin);
  const sw = Math.min(faceBitmap.width - sx, box.w * (1 + 2 * margin)), sh = Math.min(faceBitmap.height - sy, box.h * (1 + 2 * margin));
  const k = faceWidth / box.w;
  const dw = sw * k, dh = sh * k;
  ctx.drawImage(faceBitmap, sx, sy, sw, sh, bg.width * cx - dw / 2, bg.height * cy - dh / 2, dw, dh);
  faceBitmap.close();
  bg.close();
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
}

// For a headless browser driving this page.
Object.assign(window, { faceDev: { ready: Promise.all([finderPromise, modelPromise]), finder: finderPromise, findIn, check, group } });

($("files") as HTMLInputElement).addEventListener("change", async (event) => {
  const files = [...((event.target as HTMLInputElement).files ?? [])];
  lines.textContent = "";
  for (const file of files) {
    const found = await findIn(file);
    const boxes = found.faces.map((b) => `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)}`).join("; ");
    lines.textContent += `${file.name} ${found.width}x${found.height} hasFace ${found.hasFace} [${boxes}] ${found.ms} ms\n`;
    const { report: r, ms } = await check(file);
    lines.textContent += `  checkPhoto ${r.answer} likelihood ${r.likelihood.toFixed(3)} steps ${r.steps.map((s) => `${s.test}:${s.result.status}`).join(" ")} ${ms} ms\n`;
    report.textContent = JSON.stringify(r, null, 2);
  }
});
