import { describe, expect, it } from "vitest";
import {
  computeFaceVsBackgroundSharpnessRatio,
  computeJpegBlockiness,
  computeLaplacianVariance,
  rgbaToChwFloat32,
} from "./image-math";
import { evaluateQualityMetrics } from "./quality-check";
import { runOriginCheck } from "./origin-check";
import {
  computeLandmarkJitter,
  estimateEyeAspectRatio,
  estimateMouthOpenRatio,
  evaluateLiveMeasurements,
} from "./live-check";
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

  it("detects soft inner face patch against sharp background", () => {
    const w = 64;
    const h = 64;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const inFace = x >= 20 && x < 44 && y >= 20 && y < 44;
        const val = inFace ? 128 : (x + y) % 2 === 0 ? 0 : 255;
        const idx = (y * w + x) * 4;
        rgba[idx] = val;
        rgba[idx + 1] = val;
        rgba[idx + 2] = val;
        rgba[idx + 3] = 255;
      }
    }

    const ratio = computeFaceVsBackgroundSharpnessRatio(rgba, w, h, {
      minX: 20 / w,
      minY: 20 / h,
      maxX: 44 / w,
      maxY: 44 / h,
    });
    expect(ratio).toBeLessThan(0.1);
  });

  it("computes Eye Aspect Ratio, mouth open ratio, and landmark jitter", () => {
    const pt = (x: number, y: number) => ({ x, y, z: 0, visibility: 1 });
    const landmarks = Array.from({ length: 468 }, () => pt(0.5, 0.5));
    // Left eye open: horizontal 0.1, vertical 0.03 -> EAR ~ 0.3
    landmarks[33] = pt(0.3, 0.4);
    landmarks[133] = pt(0.4, 0.4);
    landmarks[160] = pt(0.33, 0.385);
    landmarks[144] = pt(0.33, 0.415);
    landmarks[158] = pt(0.37, 0.385);
    landmarks[153] = pt(0.37, 0.415);
    // Right eye closed: vertical 0.005 -> EAR ~ 0.05
    landmarks[362] = pt(0.6, 0.4);
    landmarks[263] = pt(0.7, 0.4);
    landmarks[385] = pt(0.63, 0.3975);
    landmarks[380] = pt(0.63, 0.4025);
    landmarks[387] = pt(0.67, 0.3975);
    landmarks[373] = pt(0.67, 0.4025);

    const ear = estimateEyeAspectRatio(landmarks);
    expect(ear.earLeft).toBeCloseTo(0.3, 2);
    expect(ear.earRight).toBeCloseTo(0.05, 2);
    expect(ear.asymmetry).toBeGreaterThan(0.2);

    // Mouth open: width 0.2, vertical gap 0.1 -> ratio 0.5
    landmarks[61] = pt(0.4, 0.7);
    landmarks[291] = pt(0.6, 0.7);
    landmarks[13] = pt(0.5, 0.65);
    landmarks[14] = pt(0.5, 0.75);
    expect(estimateMouthOpenRatio(landmarks)).toBeCloseTo(0.5, 2);

    const smooth = [
      { faceDetected: true, yawDegrees: 0, faceBoxAreaRatio: 0.25, centerX: 0.4, centerY: 0.5, photoScore: 0.2 },
      { faceDetected: true, yawDegrees: 15, faceBoxAreaRatio: 0.25, centerX: 0.45, centerY: 0.5, photoScore: 0.2 },
      { faceDetected: true, yawDegrees: 30, faceBoxAreaRatio: 0.25, centerX: 0.5, centerY: 0.5, photoScore: 0.2 },
    ];
    expect(computeLandmarkJitter(smooth)).toBe(0);

    const jittery = [
      { faceDetected: true, yawDegrees: 0, faceBoxAreaRatio: 0.25, centerX: 0.5, centerY: 0.5, photoScore: 0.2 },
      { faceDetected: true, yawDegrees: 15, faceBoxAreaRatio: 0.25, centerX: 0.54, centerY: 0.5, photoScore: 0.2 },
      { faceDetected: true, yawDegrees: 30, faceBoxAreaRatio: 0.25, centerX: 0.5, centerY: 0.5, photoScore: 0.2 },
    ];
    expect(computeLandmarkJitter(jittery)).toBeGreaterThan(0.1);
  });

  it("flags sharpness mismatch and jitter in evaluateLiveMeasurements as sample", () => {
    const res = evaluateLiveMeasurements({
      lookFrames: Array.from({ length: 10 }, (_, i) => ({
        faceDetected: true,
        yawDegrees: 0,
        faceBoxAreaRatio: 0.25,
        centerX: 0.5 + (i % 2 === 0 ? 0 : 0.03),
        centerY: 0.5,
        photoScore: 0.2,
        sharpnessRatio: 0.3,
      })),
      turnFrames: [
        { faceDetected: true, yawDegrees: 0, faceBoxAreaRatio: 0.25, centerX: 0.5, centerY: 0.5, photoScore: 0.2, earLeft: 0.3, earRight: 0.05, sharpnessRatio: 0.3 },
        { faceDetected: true, yawDegrees: 35, faceBoxAreaRatio: 0.25, centerX: 0.54, centerY: 0.5, photoScore: 0.21, earLeft: 0.3, earRight: 0.3, sharpnessRatio: 0.3 },
        { faceDetected: true, yawDegrees: 38, faceBoxAreaRatio: 0.25, centerX: 0.5, centerY: 0.5, photoScore: 0.22, earLeft: 0.3, earRight: 0.3, sharpnessRatio: 0.3 },
      ],
      handFrames: [
        { faceDetected: false, yawDegrees: 0, faceBoxAreaRatio: 0, centerX: 0, centerY: 0, photoScore: null },
        { faceDetected: false, yawDegrees: 0, faceBoxAreaRatio: 0, centerX: 0, centerY: 0, photoScore: null },
      ],
      turnTimedOut: false,
      handTimedOut: false,
    });

    expect(res[0].id).toBe("live_look");
    expect(res[0].source).toBe("sample");
    expect(res[0].sign).toBe("strong_fake");
    expect(res[1].id).toBe("live_turn");
    expect(res[1].source).toBe("sample");
    expect(res[1].sign).toBe("strong_fake");
  });
});
