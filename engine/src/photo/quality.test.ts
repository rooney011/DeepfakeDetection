import { describe, expect, it } from "vitest";
import { QUALITY } from "../thresholds";
import { photoWords } from "../words";
import type { PhotoModel } from "./model";
import type { PreparedPhoto } from "./prepare";
import { COMPRESSED_A_LOT, blockStrength, edgeBlur, judgeQuality } from "./quality";
import type { RGBImage } from "./resize";
import { photoRunners } from "./runners";

/** A grey image from a function of x and y. */
function image(w: number, h: number, at: (x: number, y: number) => number): RGBImage {
  const data = new Uint8ClampedArray(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = at(x, y);
      data.fill(v, (y * w + x) * 3, (y * w + x) * 3 + 3);
    }
  }
  return { width: w, height: h, data };
}

const W = 320;
const H = 256;

/** A smooth slope with 7 x 6 small squares, dark and bright in turn: a smooth scene with a few sharp edges. */
const scene = image(W, H, (x, y) => {
  const i = Math.floor((x - 20) / 40), j = Math.floor((y - 18) / 40);
  const inSquare = i >= 0 && i < 7 && j >= 0 && j < 6 && (x - 20) % 40 < 20 && (y - 18) % 40 < 20;
  if (inSquare) return (i + j) % 2 === 0 ? 10 : 250;
  return 60 + 0.25 * x + 0.2 * y;
});

/** Mean over a (2r+1)-pixel box, along rows then columns, edges clamped. */
function boxBlur(img: RGBImage, r: number): RGBImage {
  const { width: w, height: h } = img;
  const pass = (src: Uint8ClampedArray, horizontal: boolean): Uint8ClampedArray => {
    const out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let k = -r; k <= r; k++) {
            const xx = horizontal ? Math.min(w - 1, Math.max(0, x + k)) : x;
            const yy = horizontal ? y : Math.min(h - 1, Math.max(0, y + k));
            sum += src[(yy * w + xx) * 3 + c] as number;
          }
          out[(y * w + x) * 3 + c] = sum / (2 * r + 1);
        }
      }
    }
    return out;
  };
  return { width: w, height: h, data: pass(pass(img.data, true), false) };
}

const blurred = boxBlur(scene, 6);

/** A small seeded random number generator, so tests are the same every run. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("edge blur", () => {
  it("passes a smooth scene with a few sharp edges", () => {
    const b = edgeBlur(scene);
    expect(b.density).toBeGreaterThanOrEqual(QUALITY.minEdgeDensity);
    expect(b.width).not.toBeNull();
    expect(b.width as number).toBeLessThan(QUALITY.blurredEdgeWidth);
    expect(b.width).toBe(1);
  });

  it("finds the same scene too blurred after a heavy box blur", () => {
    const b = edgeBlur(blurred);
    expect(b.density).toBeGreaterThanOrEqual(QUALITY.minEdgeDensity);
    expect(b.width as number).toBeGreaterThanOrEqual(QUALITY.blurredEdgeWidth);
  });

  it("passes a sharp centre on a blurred surround, as with a soft background", () => {
    const mixed = { ...blurred, data: new Uint8ClampedArray(blurred.data) };
    for (let y = Math.floor(H / 3); y < Math.floor((2 * H) / 3); y++) {
      const from = (y * W + Math.floor(W / 3)) * 3, to = (y * W + Math.floor((2 * W) / 3)) * 3;
      mixed.data.set(scene.data.subarray(from, to), from);
    }
    const b = edgeBlur(mixed);
    expect(b.width as number).toBeLessThan(QUALITY.blurredEdgeWidth);
  });

  it("does not judge a smooth scene with soft shapes and no strong edges", () => {
    const soft = image(W, H, (x, y) => 90 + 60 * Math.exp(-((x - 100) ** 2 + (y - 120) ** 2) / 1800) + 50 * Math.exp(-((x - 230) ** 2 + (y - 90) ** 2) / 2400));
    const b = edgeBlur(soft);
    expect(b.density).toBeLessThan(QUALITY.minEdgeDensity);
    expect(b.width).toBeNull();
  });

  it("handles a flat image and tiny images without dividing by zero", () => {
    expect(edgeBlur(image(W, H, () => 128))).toEqual({ density: 0, width: null });
    expect(edgeBlur(image(1, 1, () => 0))).toEqual({ density: 0, width: null });
    expect(edgeBlur(image(3, 2, (x) => x * 100))).toEqual({ density: 0, width: null });
  });
});

describe("JPEG block strength", () => {
  // Each 8 x 8 block is flat with its own level, as in a photo saved at very low quality.
  const blocky = (dx: number, dy: number) =>
    image(W, H, (x, y) => {
      const bx = Math.floor((x + dx) / 8), by = Math.floor((y + dy) / 8);
      return 60 + ((bx * 37 + by * 91) % 120) + 0.3 * ((x + dx) % 8);
    });

  it("is high for strong 8 x 8 steps", () => {
    expect(blockStrength(blocky(0, 0))).toBeGreaterThan(5 * QUALITY.strongBlocks);
  });

  it("finds the grid when it does not start at the corner, as after a rotation", () => {
    expect(blockStrength(blocky(3, 5))).toBeGreaterThan(5 * QUALITY.strongBlocks);
  });

  it("is low for a smooth image and for fine grain with no grid", () => {
    // Sharp-edged discs on a slope: their edges fall on every position, not on an 8-pixel grid.
    const discs = image(W, H, (x, y) => {
      for (const [cx, cy, r, v] of [[70, 60, 33, 15], [200, 150, 51, 240], [270, 50, 23, 30], [110, 200, 41, 220]] as const) {
        if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return v;
      }
      return 60 + 0.25 * x + 0.2 * y;
    });
    expect(blockStrength(discs)).toBeLessThan(0.2);
    expect(blockStrength(image(W, H, (x, y) => 40 + 0.3 * x + 0.2 * y))).toBeLessThan(0.05);
    const r = random(7);
    expect(blockStrength(image(W, H, () => 100 + 40 * r()))).toBeLessThan(0.1);
  });

  it("is 0 for a flat image and for images too small to hold a block", () => {
    expect(blockStrength(image(W, H, () => 128))).toBe(0);
    expect(blockStrength(image(1, 1, () => 0))).toBe(0);
    expect(blockStrength(image(5, 3, (x) => x * 50))).toBe(0);
  });

  it("gives the same answer when a large photo is sampled in bands", () => {
    // 2400 x 1000 is over the sampling limit, so only every second band of 8 rows is read.
    const big = image(2400, 1000, (x, y) => 60 + ((Math.floor(x / 8) * 37 + Math.floor(y / 8) * 91) % 120));
    const s = blockStrength(big);
    expect(Number.isFinite(s)).toBe(true);
    expect(s).toBeGreaterThan(5 * QUALITY.strongBlocks);
  });
});

describe("quality verdict", () => {
  const ok = { width: 1200, height: 900, edgeWidth: 2, blockStrength: 0.05 };

  it("is usable for a large sharp photo", () => {
    expect(judgeQuality(ok)).toEqual({ usable: true, small: false, blurred: false, compressed: false, finding: photoWords.qualityOk });
  });

  it("is not usable when too small", () => {
    const v = judgeQuality({ ...ok, width: QUALITY.minShortSide - 1 });
    expect(v.usable).toBe(false);
    expect(v.finding).toBe(photoWords.tooSmall);
  });

  it("is not usable when too blurred, at the limit and above", () => {
    for (const edgeWidth of [QUALITY.blurredEdgeWidth, QUALITY.blurredEdgeWidth + 5]) {
      const v = judgeQuality({ ...ok, edgeWidth });
      expect(v.usable).toBe(false);
      expect(v.finding).toBe(photoWords.tooBlurred);
    }
    expect(judgeQuality({ ...ok, edgeWidth: QUALITY.blurredEdgeWidth - 0.5 }).usable).toBe(true);
  });

  it("never calls a smooth scene blurred when blur cannot be judged", () => {
    expect(judgeQuality({ ...ok, edgeWidth: null }).usable).toBe(true);
  });

  it("adds the compression sentence only when the blocks are very strong, and never blocks for it", () => {
    const v = judgeQuality({ ...ok, blockStrength: QUALITY.strongBlocks });
    expect(v.usable).toBe(true);
    expect(v.compressed).toBe(true);
    expect(v.finding).toBe(`${photoWords.qualityOk} ${COMPRESSED_A_LOT}`);
    expect(judgeQuality({ ...ok, blockStrength: QUALITY.strongBlocks - 0.01 }).finding).toBe(photoWords.qualityOk);
    expect(judgeQuality({ ...ok, edgeWidth: 20, blockStrength: 3 }).finding).toBe(photoWords.tooBlurred);
  });

  it("small images are checked before blur", () => {
    expect(judgeQuality({ ...ok, width: 100, edgeWidth: 20 }).finding).toBe(photoWords.tooSmall);
  });
});

describe("quality runner", () => {
  const photo = (edgeWidth: number | null): PreparedPhoto => ({
    width: 1200, height: 900, sharpness: 2.5, edgeWidth, edgeDensity: 3, blockStrength: 0.1,
    input: new Float32Array(0), stabilityInput: new Float32Array(0),
  });
  const model = {} as PhotoModel; // the quality runner never calls the model

  it("lets a smooth photo with low old sharpness through", async () => {
    const r = await photoRunners(photo(null), model).quality();
    expect(r).toMatchObject({ id: "quality", source: "real", status: "done", sign: "none", finding: photoWords.qualityOk });
  });

  it("stops a blurred photo", async () => {
    const r = await photoRunners(photo(12), model).quality();
    expect(r).toMatchObject({ sign: "not_useful", finding: photoWords.tooBlurred });
  });
});
