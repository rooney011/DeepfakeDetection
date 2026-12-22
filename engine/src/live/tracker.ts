// Browser only: MediaPipe face and hand tracking on the video we receive, never on the other person's device.

import { FaceLandmarker, FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { type Box, type Frame, handCoversFace } from "./analyze";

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
    // The box is in this frame's pixels. The size goes with it, so a change of video size is not read as a jump.
    return { t, face, yaw, handOverFace, videoWidth: w, videoHeight: h };
  }

  close(): void {
    this.lastFace = null;
    this.face.close();
    this.hand.close();
  }
}
