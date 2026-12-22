import { PHOTO_PREPROCESS } from "@deepfake/engine";

/**
 * Converts a 384x384 RGBA pixel buffer into a [1, 3, 384, 384] CHW Float32Array
 * using the exact CLIP normalization constants from training/photo_common.py.
 */
export function rgbaToChwFloat32(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const size = PHOTO_PREPROCESS.cropSize;
  if (width !== size || height !== size) {
    throw new Error(`Expected ${size}x${size} image data, got ${width}x${height}.`);
  }
  const channelPixels = size * size;
  const out = new Float32Array(3 * channelPixels);
  const [meanR, meanG, meanB] = PHOTO_PREPROCESS.mean;
  const [stdR, stdG, stdB] = PHOTO_PREPROCESS.std;

  for (let i = 0; i < channelPixels; i++) {
    const base = i * 4;
    const r = rgba[base] / 255;
    const g = rgba[base + 1] / 255;
    const b = rgba[base + 2] / 255;

    out[i] = (r - meanR) / stdR;
    out[channelPixels + i] = (g - meanG) / stdG;
    out[2 * channelPixels + i] = (b - meanB) / stdB;
  }

  return out;
}

function toGrayscale(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const total = width * height;
  const gray = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const base = i * 4;
    gray[i] = 0.299 * rgba[base] + 0.587 * rgba[base + 1] + 0.114 * rgba[base + 2];
  }
  return gray;
}

/**
 * Estimates image sharpness via the variance of the 3x3 discrete Laplacian.
 */
export function computeLaplacianVariance(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 3 || height < 3) return 0;
  const gray = toGrayscale(rgba, width, height);

  let count = 0;
  let mean = 0;
  let m2 = 0;

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const lap =
        gray[idx - width] +
        gray[idx + width] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      count += 1;
      const delta = lap - mean;
      mean += delta / count;
      const delta2 = lap - mean;
      m2 += delta * delta2;
    }
  }

  return count > 1 ? m2 / count : 0;
}

/**
 * Estimates 8x8 JPEG block boundary strength as the ratio of boundary diffs to interior diffs.
 */
export function computeJpegBlockiness(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 16 || height < 16) return 1;
  const gray = toGrayscale(rgba, width, height);

  let boundarySum = 0;
  let boundaryCount = 0;
  let interiorSum = 0;
  let interiorCount = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 1; x < width; x++) {
      const diff = Math.abs(gray[row + x] - gray[row + x - 1]);
      if (x % 8 === 0) {
        boundarySum += diff;
        boundaryCount += 1;
      } else {
        interiorSum += diff;
        interiorCount += 1;
      }
    }
  }

  for (let y = 1; y < height; y++) {
    const row = y * width;
    const prevRow = (y - 1) * width;
    for (let x = 0; x < width; x++) {
      const diff = Math.abs(gray[row + x] - gray[prevRow + x]);
      if (y % 8 === 0) {
        boundarySum += diff;
        boundaryCount += 1;
      } else {
        interiorSum += diff;
        interiorCount += 1;
      }
    }
  }

  if (boundaryCount === 0 || interiorCount === 0) return 1;
  const boundaryMean = boundarySum / boundaryCount;
  const interiorMean = interiorSum / interiorCount;
  if (interiorMean < 1e-3) return 1;
  return boundaryMean / interiorMean;
}

export interface NormalizedBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function cropRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { data: Uint8ClampedArray; width: number; height: number } {
  const cw = Math.max(0, x1 - x0);
  const ch = Math.max(0, y1 - y0);
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcStart = ((y0 + y) * width + x0) * 4;
    const dstStart = y * cw * 4;
    out.set(rgba.subarray(srcStart, srcStart + cw * 4), dstStart);
  }
  return { data: out, width: cw, height: ch };
}

/**
 * Compares Laplacian sharpness inside the inner face box against an outer
 * background/margin strip from the same frame to spot soft pasted face swaps.
 */
export function computeFaceVsBackgroundSharpnessRatio(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  faceBox: NormalizedBox,
): number {
  const bw = faceBox.maxX - faceBox.minX;
  const bh = faceBox.maxY - faceBox.minY;
  if (bw <= 0 || bh <= 0 || width < 24 || height < 24) return 1;

  // Inner 70% of the face box (avoids blending edge).
  const ix0 = Math.max(0, Math.floor((faceBox.minX + bw * 0.15) * width));
  const iy0 = Math.max(0, Math.floor((faceBox.minY + bh * 0.15) * height));
  const ix1 = Math.min(width, Math.floor((faceBox.maxX - bw * 0.15) * width));
  const iy1 = Math.min(height, Math.floor((faceBox.maxY - bh * 0.15) * height));

  if (ix1 - ix0 < 8 || iy1 - iy0 < 8) return 1;
  const inner = cropRgba(rgba, width, height, ix0, iy0, ix1, iy1);
  const innerVar = computeLaplacianVariance(inner.data, inner.width, inner.height);

  // Sample largest background strip outside the face box (left, right, top, or bottom).
  const fx0 = Math.max(0, Math.floor(faceBox.minX * width));
  const fy0 = Math.max(0, Math.floor(faceBox.minY * height));
  const fx1 = Math.min(width, Math.floor(faceBox.maxX * width));
  const fy1 = Math.min(height, Math.floor(faceBox.maxY * height));

  const candidates = [
    { x0: 0, y0: 0, x1: fx0, y1: height },
    { x0: fx1, y0: 0, x1: width, y1: height },
    { x0: 0, y0: 0, x1: width, y1: fy0 },
    { x0: 0, y0: fy1, x1: width, y1: height },
  ]
    .map((r) => ({ ...r, area: Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0) }))
    .filter((r) => r.x1 - r.x0 >= 8 && r.y1 - r.y0 >= 8)
    .sort((a, b) => b.area - a.area);

  if (candidates.length === 0) return 1;
  const bg = candidates[0];
  const outer = cropRgba(rgba, width, height, bg.x0, bg.y0, bg.x1, bg.y1);
  const outerVar = computeLaplacianVariance(outer.data, outer.width, outer.height);

  if (outerVar < 1) return 1;
  return Number((innerVar / outerVar).toFixed(4));
}
