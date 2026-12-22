import type { TestResult } from "@deepfake/contract";
import { QUALITY_THRESHOLDS } from "@deepfake/engine";
import { computeJpegBlockiness, computeLaplacianVariance } from "./image-math";
import { decodeImageWithExif } from "./photo-preprocess";

export interface QualityMetrics {
  width: number;
  height: number;
  shortestSide: number;
  laplacianVariance: number;
  blockiness: number;
}

export function evaluateQualityMetrics(
  metrics: QualityMetrics,
  ms: number,
): TestResult {
  if (metrics.shortestSide < QUALITY_THRESHOLDS.minShortestSidePx) {
    return {
      id: "quality",
      source: "real",
      status: "done",
      probability: null,
      sign: "not_useful",
      finding: `Photo is too small (${metrics.shortestSide} px shortest side). Ask for the original file.`,
      ms,
    };
  }

  if (metrics.laplacianVariance < QUALITY_THRESHOLDS.minLaplacianVariance) {
    return {
      id: "quality",
      source: "real",
      status: "done",
      probability: null,
      sign: "not_useful",
      finding: "Photo is too blurry to test reliably. Ask for the original file.",
      ms,
    };
  }

  const highBlockiness = metrics.blockiness > QUALITY_THRESHOLDS.maxBlockinessRatio;
  return {
    id: "quality",
    source: "real",
    status: "done",
    probability: null,
    sign: "none",
    finding: highBlockiness
      ? "Photo is clear enough to scan, though heavy compression was seen."
      : "Photo is clear and large enough to test.",
    ms,
  };
}

export async function runQualityCheck(blob: Blob): Promise<{
  result: TestResult;
  metrics: QualityMetrics;
}> {
  const start = performance.now();
  const bitmap = await decodeImageWithExif(blob);

  try {
    const { width, height } = bitmap;
    const shortestSide = Math.min(width, height);

    // Downscale huge photos only for blur/blockiness metric calculation while keeping >= 512px detail.
    const maxSampleDim = 512;
    const scale = Math.max(width, height) > maxSampleDim ? maxSampleDim / Math.max(width, height) : 1;
    const sw = Math.max(1, Math.round(width * scale));
    const sh = Math.max(1, Math.round(height * scale));

    const canvas = new OffscreenCanvas(sw, sh);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("2D context unavailable for quality check.");
    }
    ctx.drawImage(bitmap, 0, 0, sw, sh);
    const { data } = ctx.getImageData(0, 0, sw, sh);

    const metrics: QualityMetrics = {
      width,
      height,
      shortestSide,
      laplacianVariance: computeLaplacianVariance(data, sw, sh),
      blockiness: computeJpegBlockiness(data, sw, sh),
    };

    const ms = Math.round(performance.now() - start);
    return {
      result: evaluateQualityMetrics(metrics, ms),
      metrics,
    };
  } finally {
    bitmap.close();
  }
}
