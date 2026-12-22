// Image steps that match Pillow exactly, so the browser prepares photos the way the model was tuned.
// The resize is a port of Pillow's Resample.c (precompute_coeffs, normalize_coeffs_8bpc and the
// two 8-bit passes, horizontal first), so the same pixels in give the same pixels out.

/** An RGB image, 3 bytes per pixel, rows top to bottom. */
export interface RGBImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

interface Filter {
  support: number;
  at: (x: number) => number;
}

export const BICUBIC: Filter = {
  support: 2,
  at: (x) => {
    const a = -0.5;
    const t = Math.abs(x);
    if (t < 1) return ((a + 2) * t - (a + 3)) * t * t + 1;
    if (t < 2) return (((t - 5) * t + 8) * t - 4) * a;
    return 0;
  },
};

const sinc = (x: number): number => {
  if (x === 0) return 1;
  const px = x * Math.PI;
  return Math.sin(px) / px;
};

export const LANCZOS: Filter = {
  support: 3,
  at: (x) => (x >= -3 && x < 3 ? sinc(x) * sinc(x / 3) : 0),
};

const PRECISION_BITS = 32 - 8 - 2;
const ONE = 1 << PRECISION_BITS;
const HALF = 1 << (PRECISION_BITS - 1);

interface Coefficients {
  ksize: number;
  bounds: Int32Array; // [min, count] per output pixel
  kk: Int32Array; // fixed-point weights, ksize per output pixel
}

function coefficients(inSize: number, outSize: number, filter: Filter): Coefficients {
  const scale = inSize / outSize;
  const filterScale = Math.max(scale, 1);
  const support = filter.support * filterScale;
  const ksize = Math.ceil(support) * 2 + 1;
  const bounds = new Int32Array(outSize * 2);
  const kk = new Int32Array(outSize * ksize);
  const weights = new Float64Array(ksize);
  const ss = 1 / filterScale;

  for (let xx = 0; xx < outSize; xx++) {
    const center = (xx + 0.5) * scale;
    const xmin = Math.max(Math.trunc(center - support + 0.5), 0);
    const count = Math.min(Math.trunc(center + support + 0.5), inSize) - xmin;
    let total = 0;
    for (let x = 0; x < count; x++) {
      const w = filter.at((x + xmin - center + 0.5) * ss);
      weights[x] = w;
      total += w;
    }
    for (let x = 0; x < count; x++) {
      const w = total !== 0 ? (weights[x] as number) / total : (weights[x] as number);
      kk[xx * ksize + x] = w < 0 ? Math.trunc(-0.5 + w * ONE) : Math.trunc(0.5 + w * ONE);
    }
    bounds[xx * 2] = xmin;
    bounds[xx * 2 + 1] = count;
  }
  return { ksize, bounds, kk };
}

const clip8 = (v: number): number => {
  if (v >= ONE * 256) return 255;
  if (v <= 0) return 0;
  return Math.floor(v / ONE); // same as v >> PRECISION_BITS for these positive values
};

/** Pillow's Image.resize((width, height), filter) for an RGB image. */
export function resize(img: RGBImage, width: number, height: number, filter: Filter): RGBImage {
  if (width === img.width && height === img.height) return { width, height, data: img.data.slice() };

  const horiz = coefficients(img.width, width, filter);
  const vert = coefficients(img.height, height, filter);
  const needHorizontal = width !== img.width;
  const needVertical = height !== img.height;

  // Rows of the source the vertical pass will read.
  const firstRow = vert.bounds[0] as number;
  const lastRow = (vert.bounds[height * 2 - 2] as number) + (vert.bounds[height * 2 - 1] as number);

  let src = img;
  let rowOffset = 0;
  if (needHorizontal) {
    const rows = lastRow - firstRow;
    const out = new Uint8ClampedArray(width * rows * 3);
    for (let y = 0; y < rows; y++) {
      const inRow = (y + firstRow) * img.width * 3;
      for (let xx = 0; xx < width; xx++) {
        const xmin = horiz.bounds[xx * 2] as number;
        const count = horiz.bounds[xx * 2 + 1] as number;
        const k = xx * horiz.ksize;
        let r = HALF, g = HALF, b = HALF;
        for (let x = 0; x < count; x++) {
          const w = horiz.kk[k + x] as number;
          const p = inRow + (x + xmin) * 3;
          r += (img.data[p] as number) * w;
          g += (img.data[p + 1] as number) * w;
          b += (img.data[p + 2] as number) * w;
        }
        const o = (y * width + xx) * 3;
        out[o] = clip8(r);
        out[o + 1] = clip8(g);
        out[o + 2] = clip8(b);
      }
    }
    src = { width, height: rows, data: out };
    rowOffset = firstRow;
  }

  if (!needVertical) return src;

  const out = new Uint8ClampedArray(width * height * 3);
  for (let yy = 0; yy < height; yy++) {
    const ymin = (vert.bounds[yy * 2] as number) - rowOffset;
    const count = vert.bounds[yy * 2 + 1] as number;
    const k = yy * vert.ksize;
    for (let xx = 0; xx < width; xx++) {
      let r = HALF, g = HALF, b = HALF;
      for (let y = 0; y < count; y++) {
        const w = vert.kk[k + y] as number;
        const p = ((y + ymin) * width + xx) * 3;
        r += (src.data[p] as number) * w;
        g += (src.data[p + 1] as number) * w;
        b += (src.data[p + 2] as number) * w;
      }
      const o = (yy * width + xx) * 3;
      out[o] = clip8(r);
      out[o + 1] = clip8(g);
      out[o + 2] = clip8(b);
    }
  }
  return { width, height, data: out };
}

/** Pillow's Image.crop((left, top, right, bottom)), inside the image. */
export function crop(img: RGBImage, left: number, top: number, right: number, bottom: number): RGBImage {
  const width = right - left;
  const height = bottom - top;
  const data = new Uint8ClampedArray(width * height * 3);
  for (let y = 0; y < height; y++) {
    const from = ((y + top) * img.width + left) * 3;
    data.set(img.data.subarray(from, from + width * 3), y * width * 3);
  }
  return { width, height, data };
}

/** Python's round(): halves go to the even number. */
export function pyRound(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}
