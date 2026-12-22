// Browser only: does a photo show a face? MediaPipe Face Landmarker in IMAGE mode, run on the phone.
// The photo is never sent anywhere. The search itself (shrink, whole image, then tiles) is in search.ts.

import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import type { Box } from "../live/analyze";
import { FACE_SEARCH } from "../thresholds";
import { type Region, boxFromPoints, searchFaces, searchScale } from "./search";

export interface FaceFinderOptions {
  /** Where the page serves @mediapipe/tasks-vision/wasm. A trailing "/" is removed, because MediaPipe adds its own. */
  wasmBase: string;
  /** Where the page serves face_landmarker.task. */
  modelUrl: string;
  /** Leave it out to try the GPU first and fall back to the CPU. */
  delegate?: "GPU" | "CPU";
}

/** A decoded photo. For an <img>, wait until it has loaded. */
export type FaceImage = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

export interface FaceSearch {
  hasFace: boolean;
  /** One box per face, in pixels of the image as given. */
  faces: Box[];
}

type Canvas = OffscreenCanvas | HTMLCanvasElement;
type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export class FaceFinder {
  private constructor(
    private readonly landmarker: FaceLandmarker,
    /** "GPU", or "CPU" when the GPU could not be used. */
    readonly delegate: "GPU" | "CPU",
  ) {}

  static async create(options: FaceFinderOptions): Promise<FaceFinder> {
    try {
      const fileset = await FilesetResolver.forVisionTasks(options.wasmBase.replace(/\/+$/, ""));
      const make = (delegate: "GPU" | "CPU") =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: options.modelUrl, delegate },
          runningMode: "IMAGE",
          numFaces: FACE_SEARCH.maxFacesPerLook,
        });
      if (options.delegate) return new FaceFinder(await make(options.delegate), options.delegate);
      try {
        return new FaceFinder(await make("GPU"), "GPU");
      } catch {
        return new FaceFinder(await make("CPU"), "CPU");
      }
    } catch (cause) {
      throw new Error("The face finder could not start.", { cause });
    }
  }

  /**
   * Finds the faces in a photo. Small faces in big photos too: the photo is shrunk to at most 1280 pixels on
   * its longest side, searched whole, and if no face shows, searched again in overlapping tiles (square ones
   * for a photo more than 2:1, such as a long screenshot).
   * The signal stops the search between two looks; find then throws.
   */
  async find(image: FaceImage, signal?: AbortSignal): Promise<FaceSearch> {
    const { width, height } = sizeOf(image);
    if (!(width > 0 && height > 0)) throw new Error("FaceFinder.find needs a decoded image with a size. Wait until it has loaded.");
    const scale = searchScale(width, height);
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const whole = context(w, h);
    whole.imageSmoothingQuality = "high";
    whole.drawImage(image, 0, 0, w, h);
    let tile: Context | null = null;

    const detect = (region: Region): Box[] => {
      let source: Canvas = whole.canvas;
      if (region.w !== w || region.h !== h) {
        if (!tile || tile.canvas.width !== region.w || tile.canvas.height !== region.h) tile = context(region.w, region.h);
        tile.clearRect(0, 0, region.w, region.h);
        tile.drawImage(whole.canvas, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h);
        source = tile.canvas;
      }
      const found = this.landmarker.detect(source);
      return found.faceLandmarks.flatMap((points) => boxFromPoints(points, region) ?? []);
    };

    const faces = (await searchFaces(w, h, detect, { signal, longLevels: FACE_SEARCH.browserLongLevels })).map((b) => ({
      x: b.x / scale, y: b.y / scale, w: b.w / scale, h: b.h / scale,
    }));
    return { hasFace: faces.length > 0, faces };
  }

  close(): void {
    this.landmarker.close();
  }
}

function sizeOf(image: FaceImage): { width: number; height: number } {
  if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement) {
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  return { width: image.width, height: image.height };
}

function context(width: number, height: number): Context {
  const canvas: Canvas =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d") as Context | null;
  if (!ctx) throw new Error("This browser cannot draw images.");
  return ctx;
}
