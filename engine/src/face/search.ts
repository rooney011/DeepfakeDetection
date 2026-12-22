// Where to look for faces in a photo, and how to merge what was found. Pure: no MediaPipe, no DOM.
// Same search as server/app/models.py find_faces: the whole image first, then, if no face, overlapping tiles
// (2 x 2, then 4 x 4), because MediaPipe only finds faces that fill a good part of what it sees. Long photos
// (screenshots, panoramas) get square tiles instead: see tiles().

import type { Box } from "../live/analyze";
import { FACE_SEARCH } from "../thresholds";

/** A part of the image to search, in pixels of the image being searched. */
export type Region = Box;

/** Finds faces in one region. Returns boxes in pixels of that region, measured from its top-left corner. */
export type DetectRegion = (region: Region) => Box[] | Promise<Box[]>;

export interface SearchOptions {
  levels?: readonly number[];
  /** The levels for a long photo (see isLong), searched in square tiles. */
  longLevels?: readonly number[];
  minTile?: number;
  squareFromAspect?: number;
  /** Stops the search between two regions. */
  signal?: AbortSignal;
  /** Called between two regions so the page stays responsive. Only tests replace it. */
  pause?: () => Promise<void>;
}

/**
 * True for a long photo: its long side is more than squareFromAspect times its short side (exactly 2:1 is not long).
 * Server: the same test with FACE_SEARCH_SQUARE_FROM.
 */
export function isLong(width: number, height: number, squareFromAspect: number = FACE_SEARCH.squareFromAspect): boolean {
  return Math.max(width, height) > squareFromAspect * Math.min(width, height);
}

/**
 * The regions searched at level n of a width x height image. The rule, for server/app/models.py find_faces to copy.
 * All sizes are whole pixels, and every division below rounds down (Python's //).
 *
 * - Not long (isLong false: long side at most squareFromAspect, 2, times the short side). An n x n grid of tiles that overlap by
 *   half, unchanged: each tile is 2 * width / (n + 1) wide and 2 * height / (n + 1) high. Tile (i, j), for i and
 *   j from 0 to n - 1, starts at x = i * width / (n + 1) and y = j * height / (n + 1). Order: i outer, j inner.
 * - Long (screenshots, panoramas). MediaPipe pads what it sees to a square, so a face in a thin strip ends up too
 *   small to find. The tiles are squares instead: side = 2 * short / (n + 1), where short = min(width, height),
 *   and step = max(1, side / 2). On each axis of length L, the starts are 0, step, 2 * step, ... while below
 *   L - side, then L - side itself (just [0] when L = side). Every pair (x start, y start) is one tile of
 *   side x side. Order: x outer, y inner. Level 1 is squares the size of the short side.
 * - Either way: if a tile would be under minTile on a side, there are no tiles at this level.
 */
export function tiles(
  width: number,
  height: number,
  n: number,
  minTile: number = FACE_SEARCH.minTile,
  squareFromAspect: number = FACE_SEARCH.squareFromAspect,
): Region[] {
  const out: Region[] = [];
  if (isLong(width, height, squareFromAspect)) {
    const side = Math.floor((2 * Math.min(width, height)) / (n + 1));
    if (side < Math.max(1, minTile)) return [];
    const step = Math.max(1, Math.floor(side / 2));
    for (const x of starts(width, side, step)) {
      for (const y of starts(height, side, step)) out.push({ x, y, w: side, h: side });
    }
    return out;
  }
  const w = Math.floor((2 * width) / (n + 1));
  const h = Math.floor((2 * height) / (n + 1));
  if (Math.min(w, h) < minTile) return [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      out.push({ x: Math.floor((i * width) / (n + 1)), y: Math.floor((j * height) / (n + 1)), w, h });
    }
  }
  return out;
}

/** Where square tiles start on an axis of this length: every step while below length - side, then length - side. */
function starts(length: number, side: number, step: number): number[] {
  const out: number[] = [];
  for (let s = 0; s < length - side; s += step) out.push(s);
  out.push(length - side);
  return out;
}

/** Scale that brings the longest side down to maxSide. Never enlarges. */
export function searchScale(width: number, height: number, maxSide: number = FACE_SEARCH.maxSide): number {
  const longest = Math.max(width, height);
  return longest > maxSide ? maxSide / longest : 1;
}

/**
 * The box around face points given as 0 to 1 of a region, in pixels of that region (from its top-left corner),
 * cut to the region. Null if nothing is left.
 */
export function boxFromPoints(points: readonly { x: number; y: number }[], region: { w: number; h: number }): Box | null {
  if (points.length === 0) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  // MediaPipe guesses points outside the region for a face cut by its edge. Keep only the part inside.
  return clip({ x: x0 * region.w, y: y0 * region.h, w: (x1 - x0) * region.w, h: (y1 - y0) * region.h }, region.w, region.h);
}

/** Keeps one box per face: the biggest, when boxes are close enough to be the same face. */
export function mergeFaces(boxes: readonly Box[], share: number = FACE_SEARCH.sameFaceCentreShare): Box[] {
  const byArea = [...boxes].sort((a, b) => b.w * b.h - a.w * a.h);
  const kept: Box[] = [];
  for (const box of byArea) {
    if (!kept.some((k) => sameFace(k, box, share))) kept.push(box);
  }
  return kept;
}

function sameFace(bigger: Box, other: Box, share: number): boolean {
  const dx = bigger.x + bigger.w / 2 - (other.x + other.w / 2);
  const dy = bigger.y + bigger.h / 2 - (other.y + other.h / 2);
  return Math.hypot(dx, dy) < share * Math.max(bigger.w, bigger.h);
}

/**
 * Searches a width x height image: the whole of it, then all the tiles of each level in turn (levels, or
 * longLevels for a long photo), and stops after the first of these that finds a face. Returns boxes in pixels of
 * that image. Throws if the signal stops it. Server: FACE_SEARCH_LEVELS (2, 4) and FACE_SEARCH_LONG_LEVELS (1, 2, 4).
 */
export async function searchFaces(width: number, height: number, detect: DetectRegion, options: SearchOptions = {}): Promise<Box[]> {
  const {
    levels = FACE_SEARCH.levels,
    longLevels = FACE_SEARCH.longLevels,
    minTile = FACE_SEARCH.minTile,
    squareFromAspect = FACE_SEARCH.squareFromAspect,
    signal,
    pause = nextTask,
  } = options;
  if (Math.min(width, height) < minTile) return [];
  const look = async (regions: readonly Region[]): Promise<Box[]> => {
    const found: Box[] = [];
    for (const region of regions) {
      signal?.throwIfAborted();
      for (const box of await detect(region)) {
        const placed = clip({ ...box, x: box.x + region.x, y: box.y + region.y }, width, height);
        if (placed) found.push(placed);
      }
      await pause();
    }
    return mergeFaces(found);
  };
  const whole = await look([{ x: 0, y: 0, w: width, h: height }]);
  if (whole.length > 0) return whole;
  for (const n of isLong(width, height, squareFromAspect) ? longLevels : levels) {
    const found = await look(tiles(width, height, n, minTile, squareFromAspect));
    if (found.length > 0) return found;
  }
  return [];
}

function clip(box: Box, width: number, height: number): Box | null {
  const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y);
  const x1 = Math.min(width, box.x + box.w), y1 = Math.min(height, box.y + box.h);
  if (!(x1 > x0 && y1 > y0)) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
