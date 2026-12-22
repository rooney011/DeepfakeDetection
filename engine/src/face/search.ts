// Where to look for faces in a photo, and how to merge what was found. Pure: no MediaPipe, no DOM.
// Same search as server/app/models.py find_faces: the whole image first, then, if no face, overlapping tiles
// (2 x 2, then 4 x 4), because MediaPipe only finds faces that fill a good part of what it sees.

import type { Box } from "../live/analyze";

// These limits move to thresholds.ts later. They match server/app/thresholds.py.
/** The photo is shrunk so its longest side is at most this many pixels before the search. Faster, same tiles. */
export const FACE_SEARCH_MAX_SIDE = 1280;
/** Tile grids tried in order when the whole image shows no face: 2 x 2, then 4 x 4. Tiles overlap by half. */
export const FACE_SEARCH_LEVELS: readonly number[] = [2, 4];
/** Nothing smaller than this on a side is searched (MIN_FACE_TILE on the server). */
export const MIN_FACE_TILE = 32;
/**
 * Two boxes are the same face when their centres are closer than this share of the bigger box's longest side.
 * Starting guess. The server compares nose tips with the distance between the eyes, which is about 0.4 of a
 * face box; a little more here, because a face cut by a tile edge gives a smaller, shifted box.
 */
export const SAME_FACE_CENTRE_SHARE = 0.5;

/** A part of the image to search, in pixels of the image being searched. */
export type Region = Box;

/** Finds faces in one region. Returns boxes in pixels of that region, measured from its top-left corner. */
export type DetectRegion = (region: Region) => Box[] | Promise<Box[]>;

export interface SearchOptions {
  levels?: readonly number[];
  minTile?: number;
  /** Stops the search between two regions. */
  signal?: AbortSignal;
  /** Called between two regions so the page stays responsive. Only tests replace it. */
  pause?: () => Promise<void>;
}

/** The tiles of an n x n grid that overlap by half, as on the server. Tiles under minTile on a side are left out. */
export function tiles(width: number, height: number, n: number, minTile = MIN_FACE_TILE): Region[] {
  const w = Math.floor((2 * width) / (n + 1));
  const h = Math.floor((2 * height) / (n + 1));
  if (Math.min(w, h) < minTile) return [];
  const out: Region[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      out.push({ x: Math.floor((i * width) / (n + 1)), y: Math.floor((j * height) / (n + 1)), w, h });
    }
  }
  return out;
}

/** Scale that brings the longest side down to maxSide. Never enlarges. */
export function searchScale(width: number, height: number, maxSide = FACE_SEARCH_MAX_SIDE): number {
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
export function mergeFaces(boxes: readonly Box[], share = SAME_FACE_CENTRE_SHARE): Box[] {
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
 * Searches a width x height image: the whole of it, then each tile grid in turn, and stops at the first that
 * finds a face. Returns boxes in pixels of that image. Throws if the signal stops it.
 */
export async function searchFaces(width: number, height: number, detect: DetectRegion, options: SearchOptions = {}): Promise<Box[]> {
  const { levels = FACE_SEARCH_LEVELS, minTile = MIN_FACE_TILE, signal, pause = nextTask } = options;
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
  for (const n of levels) {
    const found = await look(tiles(width, height, n, minTile));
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
