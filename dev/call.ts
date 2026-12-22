// Dev page for the call: two browsers, one room, the live check run on the received video.
//   https://<laptop IP>:5173/call.html        starts a room: this side runs the check
//   the "#join=..." link it shows             the other side: is checked
// The room goes through this page's own address (/api, passed to the model server by vite.config.ts),
// so both phones only need to reach the laptop. Add ?server=<address> to use another server instead.
// With no STUN or TURN server, both devices must be on the same network.
// After each check, the checking side shows a "Save frames" link: the frame numbers of each move (no images) as one
// JSON file that engine/scripts/fit-live.ts reads. Add ?label=real or ?label=swapped to the address so the file name
// says which it was, then put the file in data/live/real or data/live/swapped.
import { type Frame, LiveTracker, type Report, joinCall, liveRunners, makeRoomCode, onInstruction, remoteLiveSession, runAgent } from "@dfd/engine";
import { LIVE_STEPS, type LabelledSession } from "../engine/src/live/fit";

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const remote = $("remote") as HTMLVideoElement;
const local = $("local") as HTMLVideoElement;
const params = new URLSearchParams(location.search);
const serverUrl = params.get("server") ?? `${location.origin}/api`;
const labelParam = params.get("label")?.toLowerCase();
const label = labelParam === "real" || labelParam === "swapped" ? labelParam : null;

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
  /** The saved frames file's name and contents, once a check has given frames. */
  saved: null as { name: string; json: string } | null,
  remoteFrames: () => remote.getVideoPlaybackQuality().totalVideoFrames,
};
Object.assign(window, { dfd: debug });

const localStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: true });
local.srcObject = localStream;
const call = joinCall({ serverUrl, code, localStream });
/** The checked side: a check is running, so its instruction is on screen. */
let checkRunning = false;
call.onState((state) => ($("state").textContent = debug.state = state));
void call.ended.then((error) => {
  debug.error = error?.message ?? null;
  $("state").textContent = `ended${error ? `: ${error.message}` : ""}`;
  localStream.getTracks().forEach((t) => t.stop());
  // The checker hung up or the call dropped during a check: "check-ended" can never come now.
  if (role === "join" && checkRunning) {
    checkRunning = false;
    $("check").textContent = "The check is over.";
    $("say").textContent = "";
  }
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
    if (m.type === "check-started") {
      checkRunning = true;
      $("check").textContent = "A check is running.";
    }
    if (m.type === "check-ended") {
      checkRunning = false;
      $("check").textContent = "The check is over.";
      $("say").textContent = "";
    }
    if (m.type === "instruct") $("say").textContent = m.text;
  });
}

const log: Record<string, Frame[]> = {};

// The plain "Save frames" link, shown after a check that gave frames.
const save = Object.assign(document.createElement("a"), { textContent: "Save frames", hidden: true });
$("start").parentElement?.append(" ", save);
if (!label && role === "check") $("start").parentElement?.append(" (no ?label=real or ?label=swapped in the address: the file will say unlabelled)");

/** The frames of each finished move, shaped as fit-live.ts reads them: { live_look, live_turn, live_hand }. */
function framesFile(): LabelledSession["frames"] | null {
  const frames: LabelledSession["frames"] = {};
  for (const step of LIVE_STEPS) if (log[step]) frames[step] = log[step];
  return Object.keys(frames).length > 0 ? frames : null;
}

function offerFrames(): void {
  const frames = framesFile();
  if (!frames) return;
  const json = JSON.stringify(frames);
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  const time = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  const name = `live-${label ?? "unlabelled"}-${time}.json`; // this device's local time
  save.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  save.download = name;
  save.hidden = false;
  debug.saved = { name, json };
}

$("start").addEventListener("click", async () => {
  const button = $("start") as HTMLButtonElement;
  button.disabled = true;
  // One file per check: frames from an earlier check must not end up in this one.
  for (const step of Object.keys(log)) delete log[step];
  if (save.href) URL.revokeObjectURL(save.href);
  save.removeAttribute("href");
  save.hidden = true;
  debug.saved = null;
  $("say").textContent = "Loading face tracking...";
  // A new tracker for each check, closed at its end: a tracker that failed once cannot be used again (tracker.ts).
  const tracker = await LiveTracker.create({
    wasmBase: "/mediapipe/",
    faceModelUrl: "/live-models/face_landmarker.task",
    handModelUrl: "/live-models/hand_landmarker.task",
  });
  const stop = new AbortController();
  // The other person left: stop the check with the call's reason as the running move's finding, keep the report.
  void call.ended.then((error) => stop.abort(error ?? undefined));
  const session = remoteLiveSession({
    call,
    tracker,
    video: remote,
    show: (text) => ($("say").textContent = text),
    onFrames: (test, frames) => (log[test] = frames),
  });
  session.start();
  $("steps").textContent = "";
  let report: Report;
  try {
    report = await runAgent({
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
  } finally {
    session.end();
    tracker.close();
  }
  debug.report = report;
  offerFrames();
  $("say").textContent = "Done.";
  $("report").textContent = JSON.stringify(report, null, 2);
  button.disabled = call.state === "ended";
});
