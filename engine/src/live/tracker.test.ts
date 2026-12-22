import { describe, expect, it } from "vitest";
import { videoReady, wasmFolder } from "./tracker";

// The tracker itself needs a browser: it was checked in headless Chromium. These are its plain parts.

describe("video ready for the tracker", () => {
  it("is not ready before the first frame, or with a frame of zero size", () => {
    expect(videoReady({ readyState: 0, videoWidth: 0, videoHeight: 0 })).toBe(false);
    expect(videoReady({ readyState: 1, videoWidth: 640, videoHeight: 480 })).toBe(false);
    expect(videoReady({ readyState: 4, videoWidth: 0, videoHeight: 480 })).toBe(false);
    expect(videoReady({ readyState: 4, videoWidth: 640, videoHeight: 0 })).toBe(false);
  });

  it("is ready once the video has a frame with a size", () => {
    expect(videoReady({ readyState: 2, videoWidth: 640, videoHeight: 480 })).toBe(true);
    expect(videoReady({ readyState: 4, videoWidth: 320, videoHeight: 240 })).toBe(true);
  });
});

describe("MediaPipe folder", () => {
  it("drops a / at the end, because MediaPipe adds its own", () => {
    expect(wasmFolder("/mediapipe/")).toBe("/mediapipe");
    expect(wasmFolder("/mediapipe")).toBe("/mediapipe");
    expect(wasmFolder("https://example.org/mp//")).toBe("https://example.org/mp");
    expect(wasmFolder("/")).toBe("");
  });
});
