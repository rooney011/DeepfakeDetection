import { type Frame, LiveTracker, liveRunners, runAgent } from "@dfd/engine";

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const video = $("video") as HTMLVideoElement;
const log: Record<string, Frame[]> = {};

$("start").addEventListener("click", async () => {
  $("status").textContent = "Starting camera and face tracking...";
  video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  await new Promise((r) => (video.onloadeddata = r));
  const tracker = await LiveTracker.create({
    wasmBase: "/mediapipe/",
    faceModelUrl: "/live-models/face_landmarker.task",
    handModelUrl: "/live-models/hand_landmarker.task",
  });
  $("status").textContent = "Tracking.";
  const report = await runAgent({
    kind: "live",
    consent: false,
    hasFace: true,
    sha256: null,
    runners: liveRunners({
      observe: (withHands) => tracker.observe(video, withHands),
      instruct: (text) => ($("say").textContent = text),
      onFrames: (test, frames) => (log[test] = frames),
    }),
  });
  $("say").textContent = "Done.";
  $("report").textContent = JSON.stringify(report, null, 2);
  ($("save") as HTMLButtonElement).disabled = false;
});

$("save").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(log)], { type: "application/json" });
  Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `live-frames-${Date.now()}.json` }).click();
});
