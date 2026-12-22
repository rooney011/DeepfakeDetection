// Browser only: MediaPipe face and hand tracking on the video we receive, never on the other person's device.

import { FaceLandmarker, FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import type { Box, Frame } from "./analyze";

export interface TrackerOptions {
  /** Where the page serves @mediapipe/tasks-vision/wasm, ending in "/". */
  wasmBase: string;
  faceModelUrl: string;
  handModelUrl: string;
}

export class LiveTracker {
  private constructor(
    private readonly face: FaceLandmarker,
    private readonly hand: HandLandmarker,
  ) {}

  static async create(o: TrackerOptions): Promise<LiveTracker> {
    const fileset = await FilesetResolver.forVisionTasks(o.wasmBase);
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

  /** What one video frame shows: the face box, the head turn, and whether a hand covers the face. */
  observe(video: HTMLVideoElement, withHands = true, t = performance.now()): Frame {
    const w = video.videoWidth;
    const h = video.videoHeight;
    const found = this.face.detectForVideo(video, t);
    const points = found.faceLandmarks[0];
    if (!points || w === 0) return { t, face: null, yaw: null, handOverFace: false };

    const xs = points.map((p) => p.x * w);
    const ys = points.map((p) => p.y * h);
    const face: Box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    // Column-major 4x4 pose: yaw is the turn around the vertical axis.
    const m = found.facialTransformationMatrixes?.[0]?.data;
    const yaw = m ? (Math.atan2(m[8] as number, m[10] as number) * 180) / Math.PI : null;

    const hands = withHands ? this.hand.detectForVideo(video, t).landmarks : [];
    const inside = (p: { x: number; y: number }) => {
      const x = p.x * w;
      const y = p.y * h;
      return x >= face.x && x <= face.x + face.w && y >= face.y && y <= face.y + face.h;
    };
    const handOverFace = hands.some((hand) => hand.filter(inside).length / hand.length >= 0.3);
    return { t, face, yaw, handOverFace };
  }

  close(): void {
    this.face.close();
    this.hand.close();
  }
}
