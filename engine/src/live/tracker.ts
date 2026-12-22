// Browser only: MediaPipe face and hand tracking on the video we receive, never on the other person's device.

import { FaceLandmarker, FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { LIVE } from "../thresholds";
import { type Box, type Frame, THUMB_SIDE, greyThumbnail, handCoversFace, pictureChange } from "./analyze";

/** The face box is drawn at this size, then averaged down to the thumbnail. */
const CROP_SIDE = THUMB_SIDE * 4;

export interface TrackerOptions {
  /**
   * The folder where the page serves @mediapipe/tasks-vision/wasm, for example "/mediapipe".
   * MediaPipe 1.5.0 puts the "/" before the file name itself, so a "/" at the end is removed.
   */
  wasmBase: string;
  faceModelUrl: string;
  handModelUrl: string;
}

/** The parts of a <video> that videoReady reads. */
export interface VideoState {
  readyState: number;
  videoWidth: number;
  videoHeight: number;
}

/**
 * True when the video has a frame with a size. A frame of zero size makes MediaPipe throw, and its graph then stays
 * broken for the rest of the session, so such a frame must never reach it. 2 is HTMLMediaElement.HAVE_CURRENT_DATA.
 */
export function videoReady(video: VideoState): boolean {
  return video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
}

/** MediaPipe adds the "/" between the folder and the file name, so "/mediapipe/" would ask for "/mediapipe//...". */
export const wasmFolder = (base: string): string => base.replace(/\/+$/, "");

export class LiveTracker {
  /** The last face box seen, in shares of the video's width and height. A hand is looked for here when it hides the face. */
  private lastFace: Box | null = null;
  /** Set once MediaPipe has failed. Its graph stays broken, so every later frame fails too. */
  private broken = false;
  /** The face's thumbnail from the last frame where it was seen with no hand on it, during the hand move. */
  private before: Float64Array | null = null;
  private canvas: OffscreenCanvas | HTMLCanvasElement | null = null;

  private constructor(
    private readonly face: FaceLandmarker,
    private readonly hand: HandLandmarker,
  ) {}

  static async create(o: TrackerOptions): Promise<LiveTracker> {
    const fileset = await FilesetResolver.forVisionTasks(wasmFolder(o.wasmBase));
    const make = async <T>(create: (delegate: "GPU" | "CPU") => Promise<T>): Promise<T> => {
      try {
        return await create("GPU");
      } catch {
        return create("CPU");
      }
    };
    const face = await make((delegate) =>
      FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: o.faceModelUrl, delegate },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFacialTransformationMatrixes: true,
      }),
    );
    const hand = await make((delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: o.handModelUrl, delegate },
        runningMode: "VIDEO",
        numHands: 2,
      }),
    );
    return new LiveTracker(face, hand);
  }

  /**
   * What one video frame shows: the face box, the head turn, and whether a hand covers the face.
   * A video with no frame yet gives a frame with no face. If MediaPipe fails, this throws, now and on every later call,
   * so the move is recorded as not finished instead of as a face that vanished.
   */
  observe(video: HTMLVideoElement, withHands = true, t = performance.now()): Frame {
    if (this.broken) throw new Error("The face tracker failed earlier in this check and cannot be used again.");
    if (!videoReady(video)) return { t, face: null, yaw: null, handOverFace: false };
    try {
      return this.read(video, withHands, t);
    } catch (error) {
      // Never answer with a frame with no face here: lost frames count as glitches and would read as a fake sign.
      this.broken = true;
      throw new Error(`The face tracker failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private read(video: HTMLVideoElement, withHands: boolean, t: number): Frame {
    const w = video.videoWidth;
    const h = video.videoHeight;
    const found = this.face.detectForVideo(video, t);
    const points = found.faceLandmarks[0];
    let face: Box | null = null;
    let yaw: number | null = null;
    if (points && points.length > 0) {
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      const seen: Box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      this.lastFace = seen;
      face = { x: seen.x * w, y: seen.y * h, w: seen.w * w, h: seen.h * h };
      // Column-major 4x4 pose: yaw is the turn around the vertical axis.
      const m = found.facialTransformationMatrixes?.[0]?.data;
      yaw = m ? (Math.atan2(m[8] as number, m[10] as number) * 180) / Math.PI : null;
    }
    // A hand over the face often hides it from the face tracker. Look for the hand where the face was last seen,
    // so a covered face reads as covered, not as the hand gone.
    const target = this.lastFace;
    const handOverFace = withHands && target !== null && handCoversFace(this.hand.detectForVideo(video, t).landmarks, target);
    // Is the face hidden? Compare the picture where the face is (or was last seen) with the face before the hand.
    // Only in the hand move: the other moves do not need it.
    let faceChange: number | null = null;
    if (withHands && target !== null) {
      const now = this.thumbnail(video, target);
      if (now && this.before) faceChange = pictureChange(this.before, now);
      // Keep the face from before the hand. A frame the hand tracker missed but that looks changed does not replace it.
      if (now && face && !handOverFace && (faceChange === null || faceChange < LIVE.hiddenChange)) this.before = now;
    } else {
      this.before = null;
    }
    // The box is in this frame's pixels. The size goes with it, so a change of video size is not read as a jump.
    return { t, face, yaw, handOverFace, faceChange, videoWidth: w, videoHeight: h };
  }

  /** A small grey picture of the face box, or null if it cannot be read. */
  private thumbnail(video: HTMLVideoElement, box: Box): Float64Array | null {
    const w = video.videoWidth;
    const h = video.videoHeight;
    const sx = Math.max(0, box.x * w);
    const sy = Math.max(0, box.y * h);
    const sw = Math.min(w - sx, box.w * w);
    const sh = Math.min(h - sy, box.h * h);
    if (sw < 2 || sh < 2) return null;
    this.canvas ??= typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(CROP_SIDE, CROP_SIDE) : document.createElement("canvas");
    this.canvas.width = CROP_SIDE;
    this.canvas.height = CROP_SIDE;
    const ctx = this.canvas.getContext("2d", { willReadFrequently: true }) as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null;
    if (!ctx) return null;
    try {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, CROP_SIDE, CROP_SIDE);
      return greyThumbnail(ctx.getImageData(0, 0, CROP_SIDE, CROP_SIDE).data, CROP_SIDE);
    } catch {
      return null; // then only a lost face counts as hidden; the tracker itself is fine
    }
  }

  close(): void {
    this.lastFace = null;
    this.before = null;
    this.face.close();
    this.hand.close();
  }
}
