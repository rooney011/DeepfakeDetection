import { PhotoModel, photoRunners, preparePhoto, runAgent, sha256Hex } from "@dfd/engine";

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const status = $("status");
const lines = $("lines");
const report = $("report");

/** The message alone, as a page would show it: a PlainError's sentence, or the error's own text. */
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const env = `secure: ${window.isSecureContext}, isolated: ${window.crossOriginIsolated}, WebGPU: ${"gpu" in navigator}`;
const modelPromise = PhotoModel.load({ modelUrl: "/models/photo_model_int8.onnx", wasmPaths: "/ort/" });
modelPromise.then(
  (m) => (status.textContent = `Model ready on ${m.backend} in ${Math.round(m.loadMs)} ms. ${env}`),
  (e) => (status.textContent = `Model failed to load: ${messageOf(e)} ${env}`),
);

($("files") as HTMLInputElement).addEventListener("change", async (event) => {
  const files = [...((event.target as HTMLInputElement).files ?? [])];
  const model = await modelPromise;
  lines.textContent = "";
  for (const file of files) {
    try {
      const t0 = performance.now();
      const prepared = await preparePhoto(file);
      const tPrep = performance.now() - t0;
      const [p1, p2] = await model.score([prepared.input, prepared.stabilityInput]);
      const tAll = performance.now() - t0;
      lines.textContent +=
        `${file.name} AI-made chance ${p1?.toFixed(3)} after a small change ${p2?.toFixed(3)}` +
        `  (${prepared.width}x${prepared.height}, edge width ${prepared.edgeWidth ?? "not judged"}, edges ${prepared.edgeDensity.toFixed(2)}, blocks ${prepared.blockStrength.toFixed(2)}, prep ${Math.round(tPrep)} ms, total ${Math.round(tAll)} ms)\n`;
      const result = await runAgent({
        kind: "photo",
        consent: ($("consent") as HTMLInputElement).checked,
        hasFace: ($("face") as HTMLInputElement).checked,
        sha256: await sha256Hex(file),
        runners: photoRunners(prepared, model),
      });
      report.textContent = JSON.stringify(result, null, 2);
    } catch (error) {
      // preparePhoto throws when this browser cannot open the photo. No report: say so and go on to the next file.
      lines.textContent += `${file.name} not checked: ${messageOf(error)}\n`;
    }
  }
});
