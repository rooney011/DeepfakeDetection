import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlainError } from "../errors";
import { CANNOT_OPEN, assertNotBlank, decodeRGB } from "./prepare";

// The browser's decoder and canvas are stood in for here. The real browser is checked in headless Chromium
// (same bytes as the old one-canvas decode); the iPhone itself has not been tried.

type Pixel = (x: number, y: number) => [number, number, number, number];

class FakeBitmap {
  close = vi.fn();
  constructor(readonly width: number, readonly height: number, readonly at: Pixel) {}
}

/** A 2D canvas that keeps RGBA bytes, draws a bitmap 1:1, and checks how big it gets. */
class FakeCanvas {
  static made: FakeCanvas[] = [];
  readonly ctx: FakeContext;
  readonly firstArea: number;
  constructor(public width: number, public height: number) {
    this.firstArea = width * height;
    this.ctx = new FakeContext(this);
    FakeCanvas.made.push(this);
  }
  getContext() {
    return this.ctx;
  }
}

class FakeContext {
  imageSmoothingEnabled = true;
  pixels: Uint8ClampedArray;
  constructor(readonly canvas: FakeCanvas) {
    this.pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4);
  }
  clearRect(x: number, y: number, w: number, h: number) {
    expect([x, y, w, h]).toEqual([0, 0, this.canvas.width, this.canvas.height]);
    this.pixels.fill(0);
  }
  drawImage(b: FakeBitmap, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) {
    expect([dx, dy, dw, dh]).toEqual([0, 0, sw, sh]); // 1:1, never scaled
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const [r, g, bl, a] = b.at(sx + x, sy + y);
        const o = (y * this.canvas.width + x) * 4;
        // Drawing over what is there, as a canvas does: only a cleared canvas gives the bitmap's own bytes.
        this.pixels[o] = a === 255 ? r : Math.max(r, this.pixels[o] as number);
        this.pixels[o + 1] = a === 255 ? g : Math.max(g, this.pixels[o + 1] as number);
        this.pixels[o + 2] = a === 255 ? bl : Math.max(bl, this.pixels[o + 2] as number);
        this.pixels[o + 3] = Math.max(a, this.pixels[o + 3] as number);
      }
    }
  }
  getImageData(x: number, y: number, w: number, h: number) {
    expect([x, y, w]).toEqual([0, 0, this.canvas.width]);
    return { data: this.pixels.slice(0, w * h * 4) };
  }
}

/** A pattern where every pixel differs from its neighbours, so a strip in the wrong place shows. */
const pattern: Pixel = (x, y) => [(x * 7 + y) % 256, (y * 13 + x * 3) % 256, (x ^ y) % 256, 255];

function stub(bitmap: FakeBitmap | Error) {
  const make = vi.fn(async () => {
    if (bitmap instanceof Error) throw bitmap;
    return bitmap;
  });
  vi.stubGlobal("createImageBitmap", make);
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
  return make;
}

beforeEach(() => {
  FakeCanvas.made = [];
});
afterEach(() => vi.unstubAllGlobals());

describe("assertNotBlank", () => {
  it("throws the plain sentence when every byte is zero", () => {
    for (const img of [
      { width: 3, height: 2, data: new Uint8ClampedArray(18) },
      { width: 0, height: 0, data: new Uint8ClampedArray(0) },
    ]) {
      expect(() => assertNotBlank(img)).toThrow(new PlainError(CANNOT_OPEN));
      expect(() => assertNotBlank(img)).toThrow(PlainError);
    }
  });

  it("passes an image with any byte that is not zero", () => {
    const data = new Uint8ClampedArray(18);
    data[17] = 1;
    expect(() => assertNotBlank({ width: 3, height: 2, data })).not.toThrow();
  });
});

describe("decodeRGB", () => {
  it("reads a large photo in strips that fit the iPhone canvas limit, with every pixel in its place", async () => {
    const bitmap = new FakeBitmap(2_000, 2_500, pattern); // 5 million pixels: two strips
    const make = stub(bitmap);
    const img = await decodeRGB(new Blob(["x"]));
    expect(make).toHaveBeenCalledTimes(1);
    expect([img.width, img.height]).toEqual([2_000, 2_500]);
    for (const [x, y] of [[0, 0], [1_999, 0], [5, 1_999], [5, 2_000], [1_999, 2_499], [1_234, 2_345]] as const) {
      const o = (y * 2_000 + x) * 3;
      expect([...img.data.subarray(o, o + 3)], `pixel ${x},${y}`).toEqual(pattern(x, y).slice(0, 3));
    }
    // One canvas, under 4 million pixels and far under 16,777,216; smoothing off; memory given back after.
    expect(FakeCanvas.made).toHaveLength(1);
    const canvas = FakeCanvas.made[0]!;
    expect(canvas.firstArea).toBeLessThanOrEqual(4_000_000);
    expect(canvas.ctx.imageSmoothingEnabled).toBe(false);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it("starts each strip from a cleared canvas, so see-through pixels are not drawn over the last strip", async () => {
    // Top strip bright and solid, bottom strip dark and see-through: without clearing, the bright rows show through.
    const seeThrough: Pixel = (_x, y) => (y < 2_000 ? [250, 250, 250, 255] : [1, 2, 3, 0]);
    stub(new FakeBitmap(2_000, 2_500, seeThrough));
    const img = await decodeRGB(new Blob(["x"]));
    for (const y of [0, 1_999, 2_000, 2_499]) {
      const o = (y * 2_000 + 7) * 3;
      expect([...img.data.subarray(o, o + 3)], `row ${y}`).toEqual(seeThrough(7, y).slice(0, 3));
    }
  });

  it("reads a small photo in one strip", async () => {
    stub(new FakeBitmap(40, 30, pattern));
    const img = await decodeRGB(new Blob(["x"]));
    expect(FakeCanvas.made[0]!.firstArea).toBe(40 * 30);
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 40; x++) {
        const o = (y * 40 + x) * 3;
        expect([...img.data.subarray(o, o + 3)]).toEqual(pattern(x, y).slice(0, 3));
      }
    }
  });

  it("throws the plain sentence when the browser hands back only zeros", async () => {
    const bitmap = new FakeBitmap(64, 48, () => [0, 0, 0, 0]);
    stub(bitmap);
    await expect(decodeRGB(new Blob(["x"]))).rejects.toThrow(new PlainError(CANNOT_OPEN));
    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expect(FakeCanvas.made.every((c) => c.width === 0 && c.height === 0)).toBe(true);
  });

  it("throws the plain sentence when the browser cannot decode the file at all", async () => {
    const make = stub(new DOMException("The source image could not be decoded.", "InvalidStateError"));
    const error = await decodeRGB(new Blob(["not a photo"])).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PlainError);
    expect((error as Error).message).toBe(CANNOT_OPEN);
    expect(make).toHaveBeenCalledTimes(2); // once with the options, once without
  });
});
