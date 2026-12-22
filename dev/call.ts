// Dev page for the call: two browsers, one room, the live check run on the received video.
//   https://<laptop IP>:5173/call.html        starts a room: this side runs the check
//   the "#join=..." link it shows             the other side: is checked
// The room goes through this page's own address (/api, passed to the model server by vite.config.ts),
// so both phones only need to reach the laptop. Add ?server=<address> to use another server instead.
// With no STUN or TURN server, both devices must be on the same network.
import { type Frame, LiveTracker, type Report, joinCall, liveRunners, makeRoomCode, onInstruction, remoteLiveSession, runAgent } from "@dfd/engine";

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const remote = $("remote") as HTMLVideoElement;
const local = $("local") as HTMLVideoElement;
const params = new URLSearchParams(location.search);
const serverUrl = params.get("server") ?? `${location.origin}/api`;

let [role, code] = location.hash.slice(1).split("=") as [string | undefined, string | undefined];
if ((role !== "check" && role !== "join") || !code) {
  role = "check";
  code = makeRoomCode();
  history.replaceState(null, "", `#check=${code}`);
}
const joinLink = `${location.origin}${location.pathname}${location.search}#join=${code}`;
$("server").textContent = serverUrl;
Object.assign($("link"), { href: joinLink, textContent: role === "check" ? joinLink : "(you opened it)" });

// For the headless check: what happened, without reading the page.
const debug = {
  role,
  state: "opening",
  error: null as string | null,
  received: [] as unknown[],
  steps: [] as string[],
  report: null as Report | null,
  remoteFrames: () => remote.getVideoPlaybackQuality().totalVideoFrames,
};
Object.assign(window, { dfd: debug });

const localStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: true });
local.srcObject = localStream;
const call = joinCall({ serverUrl, code, localStream });
call.onState((state) => ($("state").textContent = debug.state = state));
void call.ended.then((error) => {
  debug.error = error?.message ?? null;
  $("state").textContent = `ended${error ? `: ${error.message}` : ""}`;
  localStream.getTracks().forEach((t) => t.stop());
});
$("hangup").addEventListener("click", () => call.close());

call.remoteStream.then(
  async (stream) => {
    remote.srcObject = stream;
    await new Promise((r) => (remote.onloadeddata = r));
    if (role === "check") ($("start") as HTMLButtonElement).disabled = false;
  },
  () => undefined, // call.ended shows why
);

if (role === "join") {
  onInstruction(call, (m) => {
    debug.received.push(m);
    if (m.type === "check-started") $("check").textContent = "A check is running.";
    if (m.type === "check-ended") {
      $("check").textContent = "The check is over.";
      $("say").textContent = "";
    }
    if (m.type === "instruct") $("say").textContent = m.text;
  });
}

let tracker: LiveTracker | null = null;
const log: Record<string, Frame[]> = {};

$("start").addEventListener("click", async () => {
  const button = $("start") as HTMLButtonElement;
  button.disabled = true;
  $("say").textContent = "Loading face tracking...";
  tracker ??= await LiveTracker.create({
    wasmBase: "/mediapipe/",
    faceModelUrl: "/live-models/face_landmarker.task",
    handModelUrl: "/live-models/hand_landmarker.task",
  });
  const stop = new AbortController();
  void call.ended.then(() => stop.abort()); // the other person left: stop the check, keep the report
  const session = remoteLiveSession({
    call,
    tracker,
    video: remote,
    show: (text) => ($("say").textContent = text),
    onFrames: (test, frames) => (log[test] = frames),
  });
  session.start();
  $("steps").textContent = "";
  const report = await runAgent({
    kind: "live",
    consent: false,
    hasFace: true,
    sha256: null,
    runners: liveRunners(session),
    signal: stop.signal,
    onStep: (step, likelihood) => {
      const line = `${step.test}: ${step.result.status}, ${step.result.finding} (likelihood ${likelihood.toFixed(2)})`;
      debug.steps.push(line);
      $("steps").textContent += `${line}\n`;
    },
  });
  session.end();
  debug.report = report;
  $("say").textContent = "Done.";
  $("report").textContent = JSON.stringify(report, null, 2);
  button.disabled = call.state === "ended";
});
