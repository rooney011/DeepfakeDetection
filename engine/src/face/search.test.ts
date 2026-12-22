import { describe, expect, it, vi } from "vitest";
import type { Box } from "../live/analyze";
import { type Region, boxFromPoints, isLong, mergeFaces, searchFaces, searchScale, tiles } from "./search";

const noPause = async () => undefined;

/**
 * A stand-in for MediaPipe: it sees a face only when the face fills at least minShare of the region's width,
 * and at least 60% of the face is inside the region. Boxes come back in region pixels, cut to the region.
 */
function fakeDetector(faces: readonly Box[], minShare = 0.1) {
  const looks: Region[] = [];
  const detect = vi.fn((region: Region): Box[] => {
    looks.push(region);
    return faces.flatMap((f) => {
      const x0 = Math.max(f.x, region.x), y0 = Math.max(f.y, region.y);
      const x1 = Math.min(f.x + f.w, region.x + region.w), y1 = Math.min(f.y + f.h, region.y + region.h);
      if (x1 <= x0 || y1 <= y0) return [];
      const inside = ((x1 - x0) * (y1 - y0)) / (f.w * f.h);
      if (inside < 0.6 || f.w / region.w < minShare) return [];
      return [{ x: x0 - region.x, y: y0 - region.y, w: x1 - x0, h: y1 - y0 }];
    });
  });
  return { detect, looks };
}

/**
 * A stand-in for MediaPipe that pads each region to a square, as MediaPipe does: it sees a face only when the
 * face's longest side is at least minShare of the region's longest side, and at least 60% of the face is inside.
 */
function squareDetector(faces: readonly Box[], minShare = 0.2) {
  const looks: Region[] = [];
  const detect = vi.fn((region: Region): Box[] => {
    looks.push(region);
    return faces.flatMap((f) => {
      const x0 = Math.max(f.x, region.x), y0 = Math.max(f.y, region.y);
      const x1 = Math.min(f.x + f.w, region.x + region.w), y1 = Math.min(f.y + f.h, region.y + region.h);
      if (x1 <= x0 || y1 <= y0) return [];
      const inside = ((x1 - x0) * (y1 - y0)) / (f.w * f.h);
      if (inside < 0.6 || Math.max(f.w, f.h) / Math.max(region.w, region.h) < minShare) return [];
      return [{ x: x0 - region.x, y: y0 - region.y, w: x1 - x0, h: y1 - y0 }];
    });
  });
  return { detect, looks };
}

/** The grid tiles() gave for every photo before long photos got square tiles. */
function oldGrid(width: number, height: number, n: number): Region[] {
  const w = Math.floor((2 * width) / (n + 1)), h = Math.floor((2 * height) / (n + 1));
  if (Math.min(w, h) < 32) return [];
  const out: Region[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) out.push({ x: Math.floor((i * width) / (n + 1)), y: Math.floor((j * height) / (n + 1)), w, h });
  }
  return out;
}

const inside = (box: Box, region: Region) =>
  box.x >= region.x && box.y >= region.y && box.x + box.w <= region.x + region.w && box.y + box.h <= region.y + region.h;

describe("tiles", () => {
  it("makes a 2 x 2 grid of tiles two thirds wide that overlap by half, as on the server", () => {
    expect(tiles(1280, 720, 2)).toEqual([
      { x: 0, y: 0, w: 853, h: 480 },
      { x: 0, y: 240, w: 853, h: 480 },
      { x: 426, y: 0, w: 853, h: 480 },
      { x: 426, y: 240, w: 853, h: 480 },
    ]);
  });

  it("makes 16 tiles two fifths wide for 4 x 4, covering the whole image", () => {
    const grid = tiles(1280, 720, 4);
    expect(grid).toHaveLength(16);
    for (const t of grid) expect(t).toMatchObject({ w: 512, h: 288 });
    expect(Math.max(...grid.map((t) => t.x + t.w))).toBeGreaterThanOrEqual(1280 - 1);
    expect(Math.max(...grid.map((t) => t.y + t.h))).toBeGreaterThanOrEqual(720 - 1);
  });

  it("leaves out tiles under 32 pixels on a side", () => {
    expect(tiles(100, 60, 4)).toEqual([]); // 40 x 24
    expect(tiles(100, 60, 2)).toHaveLength(4); // 66 x 40
  });

  it("keeps the old grid for photos up to 2:1, either way up", () => {
    const sizes = [[1280, 960], [960, 1280], [1280, 720], [720, 1280], [1280, 640], [640, 1280], [4000, 3000], [1920, 1080], [101, 60]];
    for (const [w, h] of sizes) {
      expect(isLong(w!, h!)).toBe(false);
      for (const n of [1, 2, 4]) expect(tiles(w!, h!, n)).toEqual(oldGrid(w!, h!, n));
    }
  });

  it("calls a photo long only beyond 2:1", () => {
    expect(isLong(1280, 640)).toBe(false);
    expect(isLong(1281, 640)).toBe(true);
    expect(isLong(640, 1281)).toBe(true);
    expect(isLong(1080, 9600)).toBe(true);
  });

  it("cuts a 1080 x 9600 screenshot into 17 squares of 1080 that cover it", () => {
    const squares = tiles(1080, 9600, 1);
    expect(squares).toHaveLength(17);
    for (const t of squares) expect(t).toMatchObject({ x: 0, w: 1080, h: 1080 });
    expect(squares.map((t) => t.y)).toEqual([...Array.from({ length: 16 }, (_, k) => k * 540), 8520]);
    // Any box up to 540 pixels tall (half a square) lies wholly inside at least one square.
    for (let y = 0; y + 540 <= 9600; y += 7) {
      const box = { x: 0, y, w: 1080, h: 540 };
      expect(squares.some((t) => inside(box, t))).toBe(true);
    }
    expect(squares.some((t) => inside({ x: 0, y: 9060, w: 1080, h: 540 }, t))).toBe(true);
  });

  it("makes smaller overlapping squares at higher levels, across both sides, ending at the far edges", () => {
    // 144 x 1280 is the 1080 x 9600 screenshot shrunk for the search.
    expect(tiles(144, 1280, 1)).toHaveLength(17); // side 144, step 72
    const two = tiles(144, 1280, 2); // side 96, step 48: x 0 and 48, y 0 to 1152 then 1184
    expect(two).toHaveLength(2 * 26);
    expect(two[0]).toEqual({ x: 0, y: 0, w: 96, h: 96 });
    expect(two.at(-1)).toEqual({ x: 48, y: 1184, w: 96, h: 96 });
    expect(tiles(144, 1280, 4)).toHaveLength(5 * 45); // side 57, step 28
    // A wide photo: squares the height of the image, along the width.
    const wide = tiles(1280, 320, 1);
    expect(wide.map((t) => t.x)).toEqual([0, 160, 320, 480, 640, 800, 960]);
    for (const t of wide) expect(t).toMatchObject({ y: 0, w: 320, h: 320 });
    for (const [w, h] of [[144, 1280], [1280, 320], [1081, 540], [80, 1280]]) {
      for (const n of [1, 2, 4]) {
        for (const t of tiles(w!, h!, n)) {
          expect(t.x + t.w).toBeLessThanOrEqual(w!);
          expect(t.y + t.h).toBeLessThanOrEqual(h!);
        }
      }
    }
  });

  it("leaves out squares under 32 pixels on a side", () => {
    expect(tiles(40, 1280, 2)).toEqual([]); // 26 x 26
    expect(tiles(40, 1280, 1)).toHaveLength(1 + Math.ceil((1280 - 40) / 20)); // 40 x 40, step 20
  });
});

describe("searchScale", () => {
  it("shrinks the longest side to 1280 and never enlarges", () => {
    expect(searchScale(3840, 2160)).toBeCloseTo(1 / 3);
    expect(searchScale(2160, 3840)).toBeCloseTo(1 / 3);
    expect(searchScale(800, 600)).toBe(1);
  });
});

describe("boxFromPoints", () => {
  it("turns 0 to 1 points into region pixels and cuts what falls outside", () => {
    const points = [{ x: -0.1, y: 0.2 }, { x: 0.5, y: 0.8 }, { x: 0.3, y: 1.2 }];
    expect(boxFromPoints(points, { w: 200, h: 100 })).toEqual({ x: 0, y: 20, w: 100, h: 80 });
  });

  it("gives null for no points or a box wholly outside", () => {
    expect(boxFromPoints([], { w: 10, h: 10 })).toBeNull();
    expect(boxFromPoints([{ x: 1.2, y: 0.5 }, { x: 1.5, y: 0.6 }], { w: 10, h: 10 })).toBeNull();
  });
});

describe("mergeFaces", () => {
  it("keeps the biggest box when two boxes are the same face", () => {
    const full = { x: 100, y: 100, w: 60, h: 70 };
    const cut = { x: 100, y: 100, w: 32, h: 70 }; // the same face cut by a tile edge
    expect(mergeFaces([cut, full])).toEqual([full]);
  });

  it("keeps faces side by side apart", () => {
    const left = { x: 100, y: 100, w: 60, h: 70 };
    const right = { x: 165, y: 105, w: 60, h: 70 };
    expect(mergeFaces([left, right])).toHaveLength(2);
  });
});

describe("searchFaces", () => {
  it("stops after the whole image when a big face shows", async () => {
    const face = { x: 400, y: 100, w: 400, h: 500 };
    const { detect } = fakeDetector([face]);
    expect(await searchFaces(1280, 720, detect, { pause: noPause })).toEqual([face]);
    expect(detect).toHaveBeenCalledTimes(1);
  });

  it("finds a small face in the 4 x 4 tiles, once, in image pixels", async () => {
    const face = { x: 900, y: 500, w: 60, h: 72 }; // 5% of the width: too small whole and in 2 x 2 tiles
    const { detect, looks } = fakeDetector([face]);
    const found = await searchFaces(1280, 720, detect, { pause: noPause });
    expect(looks).toHaveLength(1 + 4 + 16);
    expect(found).toEqual([face]);
  });

  it("finds a face in the 2 x 2 tiles and does not go on to 4 x 4", async () => {
    const face = { x: 200, y: 200, w: 100, h: 120 }; // 7.8% of the width, 11.7% of a 2 x 2 tile
    const { detect, looks } = fakeDetector([face]);
    expect(await searchFaces(1280, 720, detect, { pause: noPause })).toEqual([face]);
    expect(looks).toHaveLength(1 + 4);
  });

  it("keeps two small faces apart", async () => {
    const faces = [{ x: 100, y: 80, w: 60, h: 70 }, { x: 1000, y: 560, w: 60, h: 70 }];
    const { detect } = fakeDetector(faces);
    const found = await searchFaces(1280, 720, detect, { pause: noPause });
    expect(found).toHaveLength(2);
    expect(found).toEqual(expect.arrayContaining(faces));
  });

  it("merges a face cut by one tile with the same face whole in another", async () => {
    // Across the 4 x 4 tile edge at x = 768: the tile starting at 512 shows all of it, the one at 768 only 70%.
    const face = { x: 750, y: 300, w: 60, h: 60 };
    const { detect } = fakeDetector([face]);
    const found = await searchFaces(1280, 720, detect, { pause: noPause });
    expect(found).toEqual([face]);
  });

  it("returns nothing when no look finds a face", async () => {
    const { detect } = fakeDetector([]);
    expect(await searchFaces(1280, 720, detect, { pause: noPause })).toEqual([]);
    expect(detect).toHaveBeenCalledTimes(21);
  });

  it("does not search an image under 32 pixels on a side", async () => {
    const { detect } = fakeDetector([{ x: 0, y: 0, w: 20, h: 20 }]);
    expect(await searchFaces(31, 200, detect, { pause: noPause })).toEqual([]);
    expect(detect).not.toHaveBeenCalled();
  });

  it("cuts boxes to the image", async () => {
    const detect = () => [{ x: -10, y: 600, w: 100, h: 200 }];
    expect(await searchFaces(1280, 720, detect, { pause: noPause })).toEqual([{ x: 0, y: 600, w: 90, h: 120 }]);
  });

  it("stops between looks when the signal is aborted", async () => {
    const stop = new AbortController();
    const detect = vi.fn((): Box[] => {
      stop.abort();
      return [];
    });
    await expect(searchFaces(1280, 720, detect, { pause: noPause, signal: stop.signal })).rejects.toThrow();
    expect(detect).toHaveBeenCalledTimes(1);
  });

  it("finds a face in a long screenshot, shrunk to 144 x 1280, in squares the width of the image", async () => {
    // The 1080 x 9600 screenshot with a 300 x 430 face, shrunk for the search. The old grid missed it.
    const face = { x: 50, y: 880, w: 40, h: 57 };
    const { detect, looks } = squareDetector([face]);
    expect(await searchFaces(144, 1280, detect, { pause: noPause })).toEqual([face]);
    expect(looks).toHaveLength(1 + 17);
    const old = squareDetector([face]);
    expect(await searchFaces(144, 1280, old.detect, { pause: noPause, squareFromAspect: Infinity })).toEqual([]);
  });

  it("finds a small face in a wide panorama, shrunk to 1280 x 320, in the smallest squares", async () => {
    // The 6000 x 1500 panorama with a 175-pixel face, shrunk for the search.
    const face = { x: 700, y: 150, w: 37, h: 42 };
    const { detect, looks } = squareDetector([face]);
    expect(await searchFaces(1280, 320, detect, { pause: noPause })).toEqual([face]);
    const regions = tiles(1280, 320, 1).length + tiles(1280, 320, 2).length + tiles(1280, 320, 4).length;
    expect(looks).toHaveLength(1 + regions);
    const old = squareDetector([face]);
    expect(await searchFaces(1280, 320, old.detect, { pause: noPause, squareFromAspect: Infinity })).toEqual([]);
  });

  it("searches a long photo with no face whole, then squares at levels 1, 2 and 4 only", async () => {
    const { detect, looks } = squareDetector([]);
    expect(await searchFaces(144, 1280, detect, { pause: noPause })).toEqual([]);
    expect(looks).toHaveLength(1 + 17 + 52 + 225);
    expect(looks.slice(1).every((r) => r.w === r.h)).toBe(true);
  });

  it("waits for an async detector", async () => {
    const face = { x: 10, y: 10, w: 500, h: 500 };
    const detect = async () => [face];
    expect(await searchFaces(1280, 720, detect, { pause: noPause })).toEqual([face]);
  });
});
