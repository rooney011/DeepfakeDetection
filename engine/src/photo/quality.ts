// Photo quality: is the photo too small or too blurred for the photo test, and was it compressed a lot?
// Pure TypeScript on pixels already in memory, so it runs the same in a browser, a worker or Node.
//
// Blur is the width of strong edges (Marziliano and others, 2002), measured on the 256-pixel copy from step 2.
// A blurred photo spreads every edge over many pixels. A smooth scene (sky, sea, mist) has few strong
// edges, so it is not judged at all: a smooth photo and a blurred one look the same, and a wrong
// "too blurred" would block a real check. Each ninth of the photo is measured on its own and the
// sharpest ninth counts, so a sharp face in front of a soft background passes.

import { QUALITY } from "../thresholds";
import { photoWords } from "../words";
import type { RGBImage } from "./resize";

/** Added to the quality finding when the JPEG blocks are very strong. Never blocks a check. */
export const COMPRESSED_A_LOT = "The photo has been compressed a lot, which makes checks less sure.";

/** A change of at least this many grey levels across an edge makes it a strong edge. */
const EDGE_STEP = 32;
/** The steepest point of an edge must change by at least this many grey levels per pixel. */
const EDGE_SLOPE = 4;
/** An edge ends where its slope falls below this share of the steepest slope, or turns back. */
const EDGE_TAIL = 0.1;
/** Never walk more than this many pixels to each side of the steepest point. */
const EDGE_REACH = 32;
/** The photo is cut into GRID x GRID parts. */
const GRID = 3;
/** A part needs this many strong edges to be measured. */
const PART_EDGES = 40;
/** The width that counts in a part: this percentile of its edge widths, so a few soft edges do not decide. */
const WIDTH_PERCENTILE = 20;
/** Block strength looks at about this many pixels at most. */
const BLOCK_PIXELS = 1 << 21;

/** Grey level of each pixel, 0 to 255 (ITU-R 601 weights, as Pillow's "L"). */
export function toGrey(img: RGBImage): Float64Array {
  const { width: w, height: h, data } = img;
  const grey = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    grey[i] = 0.299 * (data[i * 3] as number) + 0.587 * (data[i * 3 + 1] as number) + 0.114 * (data[i * 3 + 2] as number);
  }
  return grey;
}

export interface EdgeBlur {
  /**
   * Steepest points of strong edges, per row and column of the photo (a wide, uneven edge can count more than once).
   * Below QUALITY.minEdgeDensity the scene is too smooth to judge.
   */
  density: number;
  /**
   * Edge width in pixels at the 256-pixel size: the 20th percentile in each ninth of the photo with enough
   * strong edges, and the smallest of those. Null when blur cannot be judged (too few strong edges).
   */
  width: number | null;
}

/** Linear percentile of sorted values, as numpy's default. */
function percentile(sorted: number[], q: number): number {
  const pos = (q / 100) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return (sorted[lo] as number) + ((sorted[hi] as number) - (sorted[lo] as number)) * (pos - lo);
}

/** Measures edge widths along every row and every column. Use it on the 256-pixel copy from step 2. */
export function edgeBlur(img: RGBImage): EdgeBlur {
  const { width: w, height: h } = img;
  const grey = toGrey(img);
  const parts: number[][] = Array.from({ length: GRID * GRID }, () => []);
  const n = Math.max(w, h);
  const v = new Float64Array(n);
  const d = new Float64Array(n);
  let count = 0;

  // One line of pixels: a row (rows = true, index = y) or a column (index = x).
  const scan = (rows: boolean, index: number): void => {
    const len = rows ? w : h;
    for (let i = 0; i < len; i++) v[i] = grey[rows ? index * w + i : i * w + index] as number;
    for (let i = 0; i < len - 1; i++) d[i] = (v[i + 1] as number) - (v[i] as number);
    for (let x = 1; x < len - 2; x++) {
      const a = Math.abs(d[x] as number);
      if (a < EDGE_SLOPE || a < Math.abs(d[x - 1] as number) || a <= Math.abs(d[x + 1] as number)) continue;
      const s = (d[x] as number) > 0 ? 1 : -1;
      const tail = a * EDGE_TAIL;
      let left = x;
      while (left > 0 && x - left < EDGE_REACH && s * (d[left - 1] as number) > tail) left--;
      let right = x + 1;
      while (right < len - 1 && right - x - 1 < EDGE_REACH && s * (d[right] as number) > tail) right++;
      if (s * ((v[right] as number) - (v[left] as number)) < EDGE_STEP) continue;
      const px = rows ? x : index;
      const py = rows ? index : x;
      const part = Math.floor((py * GRID) / h) * GRID + Math.floor((px * GRID) / w);
      (parts[part] as number[]).push(right - left);
      count++;
    }
  };
  for (let y = 0; y < h; y++) scan(true, y);
  for (let x = 0; x < w; x++) scan(false, x);

  const density = w + h > 0 ? count / (w + h) : 0;
  let width: number | null = null;
  for (const widths of parts) {
    if (widths.length < PART_EDGES) continue;
    widths.sort((p, q) => p - q);
    const pw = percentile(widths, WIDTH_PERCENTILE);
    if (width === null || pw < width) width = pw;
  }
  return { density, width: density >= QUALITY.minEdgeDensity ? width : null };
}

/**
 * JPEG block strength: how much larger the step between neighbouring pixels is on the 8-pixel block grid
 * than inside the blocks. 0 means no blocks. Measure it on the photo as decoded, before any resize,
 * because a resize hides the grid. The grid may start anywhere (for example after EXIF rotation),
 * so the strongest of the 8 positions is taken, separately for columns and rows.
 */
export function blockStrength(img: RGBImage): number {
  const { width: w, height: h, data } = img;
  const sumX = new Float64Array(8), nX = new Float64Array(8);
  const sumY = new Float64Array(8), nY = new Float64Array(8);
  let prev = new Float64Array(w);
  let row = new Float64Array(w);
  // Bands of 8 rows (plus the next row, for the step below the band). Large photos use every few bands only,
  // about BLOCK_PIXELS pixels in all, which keeps it fast on a phone. Each band still holds all 8 positions.
  const every = Math.max(1, Math.ceil((w * h) / BLOCK_PIXELS));
  for (let top = 0; top < h; top += 8 * every) {
    for (let i = 0; i <= 8 && top + i < h; i++) {
      const y = top + i;
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 3;
        row[x] = 0.299 * (data[p] as number) + 0.587 * (data[p + 1] as number) + 0.114 * (data[p + 2] as number);
      }
      if (i < 8) {
        for (let x = 0; x < w - 1; x++) {
          const k = x & 7;
          sumX[k] = (sumX[k] as number) + Math.abs((row[x + 1] as number) - (row[x] as number));
          nX[k] = (nX[k] as number) + 1;
        }
      }
      if (i > 0) {
        const k = (y - 1) & 7;
        let s = 0;
        for (let x = 0; x < w; x++) s += Math.abs((row[x] as number) - (prev[x] as number));
        sumY[k] = (sumY[k] as number) + s;
        nY[k] = (nY[k] as number) + w;
      }
      [prev, row] = [row, prev];
    }
  }
  let edge = 0, inside = 0, used = 0;
  for (const [sum, num] of [[sumX, nX], [sumY, nY]] as const) {
    if (num.some((c) => c === 0)) continue; // fewer than 9 pixels this way
    const mean = Array.from(sum, (s, i) => s / (num[i] as number));
    const top = Math.max(...mean);
    edge += top;
    inside += (mean.reduce((a, b) => a + b, 0) - top) / 7;
    used++;
  }
  if (used === 0) return 0;
  edge /= used;
  inside /= used;
  // Plus 1 grey level, so a nearly flat photo with tiny steps does not give a huge number.
  return (edge - inside) / (inside + 1);
}

/** The numbers the quality check needs (PreparedPhoto has them all). */
export interface QualityInput {
  width: number;
  height: number;
  edgeWidth: number | null;
  blockStrength: number;
}

export interface QualityVerdict {
  /** False when the photo test would not be useful: too small or too blurred. */
  usable: boolean;
  small: boolean;
  blurred: boolean;
  /** Very strong JPEG blocks. Only adds a sentence; never blocks a check. */
  compressed: boolean;
  finding: string;
}

export function judgeQuality(photo: QualityInput): QualityVerdict {
  const small = Math.min(photo.width, photo.height) < QUALITY.minShortSide;
  const blurred = photo.edgeWidth !== null && photo.edgeWidth >= QUALITY.blurredEdgeWidth;
  const compressed = photo.blockStrength >= QUALITY.strongBlocks;
  const usable = !small && !blurred;
  const first = small ? photoWords.tooSmall : blurred ? photoWords.tooBlurred : photoWords.qualityOk;
  const finding = usable && compressed ? `${first} ${COMPRESSED_A_LOT}` : first;
  return { usable, small, blurred, compressed, finding };
}
