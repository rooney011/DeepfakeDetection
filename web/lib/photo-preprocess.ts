import { PHOTO_PREPROCESS, STABILITY_THRESHOLDS } from "@deepfake/engine";
import { rgbaToChwFloat32 } from "./image-math";

function createCanvas(width: number, height: number): OffscreenCanvas {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D OffscreenCanvas context is unavailable.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return canvas;
}

/**
 * Step 1: Decode image bytes while honoring EXIF orientation.
 */
export async function decodeImageWithExif(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: "from-image" });
}

/**
 * Step 2: Resize shortest side to 256, then encode and reload as JPEG quality 0.92.
 * Matches same_format() in training/photo_common.py.
 */
export async function sameFormatBitmap(bitmap: ImageBitmap): Promise<ImageBitmap> {
  const minSide = Math.min(bitmap.width, bitmap.height);
  const k = PHOTO_PREPROCESS.sameFormatMinSide / minSide;
  const w = Math.round(bitmap.width * k);
  const h = Math.round(bitmap.height * k);

  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, w, h);

  const jpegBlob = await canvas.convertToBlob({
    type: "image/jpeg",
    quality: PHOTO_PREPROCESS.sameFormatJpegQuality,
  });
  return createImageBitmap(jpegBlob);
}

/**
 * Stability transform: crop 4% off each side, resize to 90% of step-2 size,
 * and re-save as JPEG quality 0.85. Matches light() in training/photo_common.py.
 */
export async function stabilityBitmap(sameFormatted: ImageBitmap): Promise<ImageBitmap> {
  const w = sameFormatted.width;
  const h = sameFormatted.height;
  const cropFrac = STABILITY_THRESHOLDS.cropFraction;
  const sx = Math.floor(w * cropFrac);
  const sy = Math.floor(h * cropFrac);
  const ex = Math.floor(w * (1 - cropFrac));
  const ey = Math.floor(h * (1 - cropFrac));

  const targetW = Math.floor(w * STABILITY_THRESHOLDS.resizeFactor);
  const targetH = Math.floor(h * STABILITY_THRESHOLDS.resizeFactor);

  const canvas = createCanvas(targetW, targetH);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(sameFormatted, sx, sy, ex - sx, ey - sy, 0, 0, targetW, targetH);

  const jpegBlob = await canvas.convertToBlob({
    type: "image/jpeg",
    quality: STABILITY_THRESHOLDS.jpegQuality,
  });
  return createImageBitmap(jpegBlob);
}

/**
 * Steps 3 & 4: Resize shortest side to 440, center crop 384x384, and convert to
 * normalized CHW Float32Array. Matches prep() in training/photo_common.py.
 */
export function prepareModelTensor(bitmap: ImageBitmap): Float32Array {
  const minSide = Math.min(bitmap.width, bitmap.height);
  const k = PHOTO_PREPROCESS.prepMinSide / minSide;
  const rw = Math.round(bitmap.width * k);
  const rh = Math.round(bitmap.height * k);

  const canvas = createCanvas(rw, rh);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, rw, rh);

  const cropSize = PHOTO_PREPROCESS.cropSize;
  const left = Math.floor((rw - cropSize) / 2);
  const top = Math.floor((rh - cropSize) / 2);
  const imageData = ctx.getImageData(left, top, cropSize, cropSize);

  return rgbaToChwFloat32(imageData.data, cropSize, cropSize);
}
