// Photo preparation, in exactly the order of training/photo_common.py (CLAUDE.md section 8).
// 1. EXIF rotation, RGB.  2. Shortest side 256 (Lanczos), JPEG 0.92 and back.
// 3. Shortest side 440 (Bicubic), centre crop 384.  4. Divide by 255, subtract mean, divide by std, channels first.
// Stability: after step 2, crop 4% off each side, resize to 90%, JPEG 0.85 and back, then steps 3 and 4.

import { blockStrength, edgeBlur } from "./quality";
import { BICUBIC, LANCZOS, type RGBImage, crop, pyRound, resize } from "./resize";

const MEAN = [0.48145466, 0.4578275, 0.40821073] as const;
const STD = [0.26862954, 0.26130258, 0.27577711] as const;
export const INPUT_SIZE = 384;

/** Step 2 size, before the JPEG round trip. */
export function sameFormatSize(img: RGBImage): RGBImage {
  const k = 256 / Math.min(img.width, img.height);
  return resize(img, pyRound(img.width * k), pyRound(img.height * k), LANCZOS);
}

/** The stability change, before its JPEG round trip. Note the 90% is of the size before the crop, as in Python. */
export function stabilityChange(img: RGBImage): RGBImage {
  const { width: w, height: h } = img;
  const cropped = crop(img, Math.trunc(w * 0.04), Math.trunc(h * 0.04), Math.trunc(w * 0.96), Math.trunc(h * 0.96));
  return resize(cropped, Math.trunc(w * 0.9), Math.trunc(h * 0.9), LANCZOS);
}

/** Steps 3 and 4: the model's input, [1, 3, 384, 384] float32. */
export function toModelInput(img: RGBImage): Float32Array {
  const k = 440 / Math.min(img.width, img.height);
  const big = resize(img, pyRound(img.width * k), pyRound(img.height * k), BICUBIC);
  const left = Math.floor((big.width - INPUT_SIZE) / 2);
  const top = Math.floor((big.height - INPUT_SIZE) / 2);
  const plane = INPUT_SIZE * INPUT_SIZE;
  const out = new Float32Array(3 * plane);
  for (let y = 0; y < INPUT_SIZE; y++) {
    for (let x = 0; x < INPUT_SIZE; x++) {
      const p = ((y + top) * big.width + (x + left)) * 3;
      const o = y * INPUT_SIZE + x;
      for (let c = 0; c < 3; c++) {
        out[c * plane + o] = ((big.data[p + c] as number) / 255 - (MEAN[c] as number)) / (STD[c] as number);
      }
    }
  }
  return out;
}

/** Variance of the Laplacian on the grey image. Shown for reference only: a smooth scene scores low too, so the blur decision uses edgeBlur (quality.ts). */
export function sharpness(img: RGBImage): number {
  const { width: w, height: h, data } = img;
  const grey = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    grey[i] = 0.299 * (data[i * 3] as number) + 0.587 * (data[i * 3 + 1] as number) + 0.114 * (data[i * 3 + 2] as number);
  }
  let sum = 0, sumSq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = (grey[i - 1] as number) + (grey[i + 1] as number) + (grey[i - w] as number) + (grey[i + w] as number) - 4 * (grey[i] as number);
      sum += v;
      sumSq += v * v;
      n++;
    }
  }
  return n === 0 ? 0 : sumSq / n - (sum / n) ** 2;
}

// Browser only from here: decoding and JPEG use the browser's own codecs.

/** Step 1: decode with EXIF rotation and no colour conversion (Pillow does none either). */
export async function decodeRGB(file: Blob): Promise<RGBImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image", colorSpaceConversion: "none", premultiplyAlpha: "none" });
  } catch {
    bitmap = await createImageBitmap(file);
  }
  const { width, height } = bitmap;
  const ctx = canvas2d(width, height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const data = new Uint8ClampedArray(width * height * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    data[j] = rgba[i] as number;
    data[j + 1] = rgba[i + 1] as number;
    data[j + 2] = rgba[i + 2] as number;
  }
  return { width, height, data };
}

/** Save as JPEG at this quality and load it back, as Pillow's jpeg() does. */
export async function jpegRoundTrip(img: RGBImage, quality: number): Promise<RGBImage> {
  const { width, height } = img;
  const ctx = canvas2d(width, height);
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, j = 0; j < img.data.length; i += 4, j += 3) {
    rgba[i] = img.data[j] as number;
    rgba[i + 1] = img.data[j + 1] as number;
    rgba[i + 2] = img.data[j + 2] as number;
    rgba[i + 3] = 255;
  }
  ctx.putImageData(new ImageData(rgba, width, height), 0, 0);
  const canvas = ctx.canvas;
  const blob =
    "convertToBlob" in canvas
      ? await canvas.convertToBlob({ type: "image/jpeg", quality })
      : await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("JPEG encode failed"))), "image/jpeg", quality),
        );
  return decodeRGB(blob);
}

function canvas2d(width: number, height: number): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D {
  const canvas: OffscreenCanvas | HTMLCanvasElement =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  if (!ctx) throw new Error("This browser cannot draw images.");
  return ctx;
}

export interface PreparedPhoto {
  /** Size after EXIF rotation, before any change. */
  width: number;
  height: number;
  /** Old Laplacian sharpness of the 256-pixel copy, for display only. */
  sharpness: number;
  /** Edge width in pixels on the 256-pixel copy (quality.ts edgeBlur). Null when the scene is too smooth to judge blur. */
  edgeWidth: number | null;
  /** Strong edges per row and column on the 256-pixel copy. */
  edgeDensity: number;
  /** JPEG block strength of the photo as uploaded, 0 for none. Does not block a check. */
  blockStrength: number;
  input: Float32Array;
  stabilityInput: Float32Array;
}

export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  const original = await decodeRGB(file);
  const step2 = await jpegRoundTrip(sameFormatSize(original), 0.92);
  const changed = await jpegRoundTrip(stabilityChange(step2), 0.85);
  const blur = edgeBlur(step2);
  return {
    width: original.width,
    height: original.height,
    sharpness: sharpness(step2),
    edgeWidth: blur.width,
    edgeDensity: blur.density,
    blockStrength: blockStrength(original),
    input: toModelInput(step2),
    stabilityInput: toModelInput(changed),
  };
}
