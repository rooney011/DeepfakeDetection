import { describe, expect, it } from "vitest";
import {
  computeJpegBlockiness,
  computeLaplacianVariance,
  rgbaToChwFloat32,
} from "./image-math";
import { evaluateQualityMetrics } from "./quality-check";
import { runOriginCheck } from "./origin-check";
import { evaluateLiveMeasurements } from "./live-check";
import { computeSha256 } from "./sha256";

describe("web/lib image math and local checks", () => {
  it("normalizes 384x384 RGBA into CHW Float32Array with CLIP stats", () => {
    const size = 384;
    const rgba = new Uint8ClampedArray(size * size * 4);
    // Pixel 0 = pure white (255, 255, 255, 255)
    rgba[0] = 255;
    rgba[1] = 255;
    rgba[2] = 255;
    rgba[3] = 255;

    const chw = rgbaToChwFloat32(rgba, size, size);
    expect(chw.length).toBe(3 * size * size);
    expect(chw[0]).toBeCloseTo((1 - 0.48145466) / 0.26862954, 4);
    expect(chw[size * size]).toBeCloseTo((1 - 0.4578275) / 0.26130258, 4);
    expect(chw[2 * size * size]).toBeCloseTo((1 - 0.40821073) / 0.27577711, 4);
  });

  it("flags small or blurry photos as not_useful in quality check", () => {
    const small = evaluateQualityMetrics(
      { width: 180, height: 240, shortestSide: 180, laplacianVariance: 200, blockiness: 1.0 },
      10,
    );
    expect(small.sign).toBe("not_useful");
    expect(small.probability).toBeNull();

    const blurry = evaluateQualityMetrics(
      { width: 800, height: 600, shortestSide: 600, laplacianVariance: 5, blockiness: 1.0 },
      10,
    );
    expect(blurry.sign).toBe("not_useful");

    const good = evaluateQualityMetrics(
      { width: 800, height: 600, shortestSide: 600, laplacianVariance: 180, blockiness: 1.1 },
      10,
    );
    expect(good.sign).toBe("none");
  });

  it("computes Laplacian variance and JPEG blockiness", () => {
    const w = 32;
    const h = 32;
    const flat = new Uint8ClampedArray(w * h * 4).fill(128);
    expect(computeLaplacianVariance(flat, w, h)).toBe(0);
    expect(computeJpegBlockiness(flat, w, h)).toBe(1);

    const sharp = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const val = i % 2 === 0 ? 0 : 255;
      sharp[i * 4] = val;
      sharp[i * 4 + 1] = val;
      sharp[i * 4 + 2] = val;
      sharp[i * 4 + 3] = 255;
    }
    expect(computeLaplacianVariance(sharp, w, h)).toBeGreaterThan(1000);
  });

  it("treats missing origin metadata as neutral and detects AI origin marker", async () => {
    const plainBytes = new TextEncoder().encode("plain bytes without metadata");
    const missing = await runOriginCheck(plainBytes);
    expect(missing.sign).toBe("none");
    expect(missing.probability).toBeNull();

    const aiBytes = new TextEncoder().encode(
      "jumb c2pa digitalSourceType trainedAlgorithmicMedia",
    );
    const detected = await runOriginCheck(aiBytes);
    expect(detected.sign).toBe("strong_fake");
    expect(detected.probability).toBe(0.95);
  });

  it("evaluates live check measurements and marks them sample", () => {
    const results = evaluateLiveMeasurements({
      lookFrames: Array.from({ length: 10 }, () => ({
        faceDetected: true,
        yawDegrees: 2,
        faceBoxAreaRatio: 0.25,
        centerX: 0.5,
        centerY: 0.5,
        photoScore: 0.2,
      })),
      turnFrames: [
        { faceDetected: true, yawDegrees: 5, faceBoxAreaRatio: 0.25, centerX: 0.5, centerY: 0.5, photoScore: 0.2 },
        { faceDetected: true, yawDegrees: 34, faceBoxAreaRatio: 0.24, centerX: 0.52, centerY: 0.5, photoScore: 0.22 },
      ],
      handFrames: [
        { faceDetected: true, yawDegrees: 1, faceBoxAreaRatio: 0.25, centerX: 0.5, centerY: 0.5, photoScore: 0.2 },
        { faceDetected: false, yawDegrees: 0, faceBoxAreaRatio: 0, centerX: 0, centerY: 0, photoScore: null },
        { faceDetected: false, yawDegrees: 0, faceBoxAreaRatio: 0, centerX: 0, centerY: 0, photoScore: null },
      ],
      turnTimedOut: false,
      handTimedOut: false,
    });

    expect(results.every((r) => r.source === "sample")).toBe(true);
    expect(results.every((r) => r.finding.includes("Sample"))).toBe(true);
    expect(results.map((r) => r.sign)).toEqual(["none", "none", "none"]);
  });

  it("computes SHA-256 hex digest", async () => {
    const hash = await computeSha256(new TextEncoder().encode("abc"));
    expect(hash).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
