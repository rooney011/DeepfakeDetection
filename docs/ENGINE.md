# Engine guide for the web app

For Pavan. It shows how the Next.js pages call the engine: what to call, what comes back, and the rules every page must follow. There is no design advice here, because how things look is up to you (CLAUDE.md section 12).

The engine is plain TypeScript in `engine/` and runs in the browser. The shared types live in `contract/`. Two working pages already call the engine: `dev/photo.ts` and `dev/live.ts`.

Every TypeScript example below was type-checked against the engine on 22 December 2026. None of them has run inside Next.js yet (section 9).

## What the engine gives you

| Call | What it does | Where it runs |
|---|---|---|
| `PhotoModel.load` | Loads the photo model once, in a Web Worker | Browser. Needs the network the first time only |
| `preparePhoto` | Turns a photo file into the model's input | Browser |
| `photoRunners` | The quality, photo and stability tests | Browser |
| `serverRunners`, `videoRunners` | The face-swap and voice tests | Model server, only with consent |
| `serverHealth` | Tells you if the server is up and which models are loaded | Network |
| `LiveTracker`, `liveRunners` | The three live-check moves | Browser |
| `runAgent` | Picks tests, runs them and returns a `Report` | Browser |
| `checkCaller` | The caller rules. Returns a `CallerResult` | Anywhere (pure) |
| `sha256Hex` | SHA-256 of the original file | Anywhere |
| `translate`, `translateReport`, `translateCaller` | Telugu and Hindi words (draft) | Anywhere (pure) |

`@dfd/engine` also exports every type from `contract/` (`Report`, `Step`, `TestResult`, `Answer`, `CallerInput`, `CallerResult` and the rest).

## 1. Setup

1. Use Node 20 or newer.
2. In the root `package.json`, add `web` to `workspaces`:
   ```json
   "workspaces": ["contract", "engine", "dev", "web"]
   ```
3. In `web/package.json`:
   ```json
   "dependencies": { "@dfd/engine": "*", "@dfd/contract": "*" }
   ```
   You only need `@dfd/contract` for the sample reports (section 7).
4. Run `npm install` in the project folder, not in `web/`. `onnxruntime-web` and `@mediapipe/tasks-vision` come with the engine.
5. The packages ship TypeScript source, so Next.js has to compile them:

```ts
// file: next.config.ts
// web/next.config.ts. The engine and the contract ship TypeScript source, so Next.js must compile them.
const isolation = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
];

const nextConfig = {
  transpilePackages: ["@dfd/contract", "@dfd/engine"],
  // Optional: lets the photo model use more than one thread (section 2).
  async headers() {
    return [{ source: "/:path*", headers: isolation }];
  },
};

export default nextConfig;
```

In the real file you can add `import type { NextConfig } from "next"` and give `nextConfig` that type.

6. Tests, run from the project folder:
   ```bash
   npm test            # tests in every package, including every answer rule and caller rule
   npm run typecheck   # TypeScript check in every package
   ```

If `npm install` fails with permission or symlink errors, the drive is NTFS. Move the code to `~/DeepfakeDetection` (CLAUDE.md section 13).

Import the engine only in client components (`"use client"`). Call it from event handlers or effects, never during rendering. `PhotoModel.load`, `preparePhoto` and `LiveTracker` need a browser.

## 2. Files the site must serve

| File | Get it from | Serve it at | Needed for | Required |
|---|---|---|---|---|
| `photo_model_int8.onnx` (24 MB) | `models/` on Charan's laptop. It is not in git | `/models/photo_model_int8.onnx` | Photo check | Yes |
| `ort-wasm-simd-threaded.jsep.mjs` and `ort-wasm-simd-threaded.jsep.wasm` (30 MB) | `node_modules/onnxruntime-web/dist/` | `/ort/` | Photo check | Yes, both |
| `vision_wasm_internal.js` and `vision_wasm_internal.wasm` | `node_modules/@mediapipe/tasks-vision/wasm/` | `/mediapipe/` | Live check | Yes, both |
| `face_landmarker.task` (3.6 MB) and `hand_landmarker.task` (7.8 MB) | Google's MediaPipe model store (commands below) | `/live-models/` | Live check | Yes, both |

Next.js serves everything in `web/public/` from `/`, so `web/public/models/photo_model_int8.onnx` is served at `/models/photo_model_int8.onnx`. You can pick other addresses, as long as you pass the same ones to the engine. The addresses above are the ones the dev server uses.

Why exactly these files:
- The photo worker imports `onnxruntime-web`. Its default build loads only the `jsep` pair, from the folder you pass as `wasmPaths`. The other files in `dist/` are not used. Copy the pair from the installed package every time, so it always matches the code (version 1.31.1 today).
- `LiveTracker` asks MediaPipe for `vision_wasm_internal.js` and `.wasm` in the folder you pass as `wasmBase`. MediaPipe adds the `/` itself, so pass `/mediapipe`, not `/mediapipe/`.
- `LiveTracker.create` loads both `.task` files at the start, before the hand move.

From `web/`:

```bash
mkdir -p public/models public/ort public/mediapipe public/live-models
cp ../models/photo_model_int8.onnx public/models/
cp ../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs \
   ../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm public/ort/
cp ../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js \
   ../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm public/mediapipe/
curl -fL -o public/live-models/face_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
curl -fL -o public/live-models/hand_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
```

`server/setup.sh` downloads the face file from the same place. If you have `dev/models/`, it holds the same two `.task` files.

### The photo model

- It is not in git, and it must never be committed (CLAUDE.md section 7). Ask Charan for it. It can also be made again with the tuning scripts (CLAUDE.md section 11).
- The root `.gitignore` line `models/` matches every folder named `models`, so git already ignores `web/public/models/`.
- This means a Vercel build from GitHub will not have the model. Agree with Charan before the demo on how it gets to the live site.
- The worker saves the model in the browser cache (`dfd-models`) under its address and never looks for a newer copy. When the model changes, change its address, for example `/models/photo_model_int8.onnx?v=2`.

### Headers

The dev server sends these two headers with every response:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

- They are **optional**. They let onnxruntime use up to 4 threads when WebGPU is not available. Without them it uses 1 thread: the scores are the same, it is just slower. WebGPU and MediaPipe do not need them.
- The cost: with these headers, the page can load a file from another site only if that site allows it (CORS, or a `Cross-Origin-Resource-Policy` header). Serving the files above from your own site avoids the problem. The model server already sends CORS headers, so calls to it still work.
- `window.crossOriginIsolated` is `true` when the headers work. The `headers()` part of `next.config.ts` above sets them.

### Offline

To run a photo check in airplane mode, the phone must already have the pages and their scripts (the worker's script too), the two `/ort/` files, and the model. The worker caches the model itself. Caching the rest is your PWA's job. If you precache with Workbox, or a tool built on it, raise its file size limit: by default Workbox skips files over 2 MB, and the `.wasm` file is 30 MB.

## 3. Photo check

```ts
// file: photo-check.ts
// Photo check. The quality, photo and stability tests run on the phone.
// Only the face-swap test uses the server, and only with consent.
import {
  PhotoModel,
  photoRunners,
  preparePhoto,
  runAgent,
  serverRunners,
  sha256Hex,
  type Report,
  type Runner,
  type TestId,
} from "@dfd/engine";

let model: Promise<PhotoModel> | null = null;

/** Loads the model once and reuses it. 24 MB the first time, then from the browser cache. */
export function photoModel(): Promise<PhotoModel> {
  if (!model) {
    model = PhotoModel.load({ modelUrl: "/models/photo_model_int8.onnx", wasmPaths: "/ort/" });
    model.catch(() => (model = null)); // allows another try, for example once the phone is back online
  }
  return model;
}

export interface PhotoInput {
  file: File;
  /** Does the photo show a face? The engine cannot tell yet, so the page must say. */
  hasFace: boolean;
  /** The user agreed to send this photo to our server. Ask first. Never default to true. */
  consent: boolean;
  /** The model server address, or "" when there is none. */
  serverUrl: string;
}

export async function checkPhoto({ file, hasFace, consent, serverUrl }: PhotoInput): Promise<Report> {
  const sha256 = await sha256Hex(file); // the file as the user picked it, before any change
  const prepared = await preparePhoto(file); // throws if this browser cannot read the file
  const runners: Partial<Record<TestId, Runner>> = { ...photoRunners(prepared, await photoModel()) };
  if (hasFace && consent) {
    // Always add it when it applies. Offline it fails, and the report says so.
    // If you leave it out, the engine can answer "No sign of manipulation found" without the face-swap test.
    runners.face_swap = serverRunners({ baseUrl: serverUrl, file, consent }).face_swap;
  }
  return runAgent({ kind: "photo", consent, hasFace, sha256, runners });
}
```

You get back a `Report` (section 7).

- `PhotoModel.load` is slow the first time, because it downloads 24 MB. Start it as soon as the page opens. `model.backend` is `"webgpu"` or `"wasm"`. Scores can differ from the Python reference by up to 0.09, because the int8 model behaves a little differently on each runtime (CLAUDE.md section 1).
- Pass the file exactly as the user picked it. Do not resize or compress it first: the preparation must start from the original, and the hash must be of the original.
- `sha256Hex(file)` hashes the original file, before any change.
- `preparePhoto` throws when the browser cannot read the file. `PhotoModel.load` fails when the model or the `/ort/` files cannot be loaded. Catch both and tell the user. Neither one gives a report.
- `runAgent` does not throw when a test fails. The test becomes a step with `status: "failed"`.
- Order of tests: quality first, then the photo test. Next comes stability, but only when the photo score is above 0.8, and then face swap, but only with `hasFace` and `consent`. The check stops early if the photo is too small or too blurred, or once two tests agree on a fake and the likelihood is 0.90 or more.

### `hasFace`

The engine cannot find faces in a photo yet, so the page has to tell it.

| `hasFace` | `consent` | What happens |
|---|---|---|
| `false` | either | No face-swap test. A full answer is possible, offline too |
| `true` | `false` | The face-swap test is listed as skipped. The answer can be "Likely manipulated" or "Inconclusive", never "No sign of manipulation found" (CLAUDE.md section 5) |
| `true` | `true` | Add the face-swap runner, as in the example. The server looks for the face. If it finds none, the step says "No face was found in this photo." and the answer cannot be "No sign of manipulation found" |

If you are not sure, `true` is the careful choice: it can never give a wrong "No sign of manipulation found".

### Offline

- No face: the full check runs, the same as online.
- Face, no consent: as in the table above.
- Face, with consent: the face-swap step fails ("This test could not finish."), and the answer is "Inconclusive" with the next step "Check your connection and try again." The one exception: if the photo and stability tests already gave "Likely manipulated", the server is never called.

## 4. Voice note and video

Both need the model server. Ask for consent first, every time, and pass on exactly what the user chose (CLAUDE.md rule 7).

### The server address

- `bash server/run.sh` starts the server and a Cloudflare tunnel, then prints an address like `https://something.trycloudflare.com`. **The address changes every time the script starts.**
- A page on HTTPS cannot call an `http://` address, so always use the printed `https` address. On your own laptop, pages on `http://localhost` can call `http://localhost:8000`.
- Keep the address in `web/.env.local`, for example `NEXT_PUBLIC_DFD_SERVER_URL=https://something.trycloudflare.com`, and read it from `process.env.NEXT_PUBLIC_DFD_SERVER_URL`. Next.js writes `NEXT_PUBLIC_` values into the build, so restart `next dev` or rebuild after you change it. The name is only a suggestion: nothing else reads it.
- To let only our site call the server: `DFD_ALLOWED_ORIGINS=https://your-app.vercel.app,http://localhost:3000 bash server/run.sh`.

```ts
// file: voice-and-video.ts
// Voice notes and videos are checked on the model server, and only with consent.
import { runAgent, serverHealth, serverRunners, sha256Hex, videoRunners, type Report } from "@dfd/engine";

/** The server's upload limit (server/app/thresholds.py). A bigger file only fails with "This test could not finish." */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** Is the server reachable, and is the model this check needs ready? Ask this before you offer the check. */
export async function serverCanCheck(baseUrl: string, model: "voice" | "face"): Promise<boolean> {
  const health = await serverHealth(baseUrl); // null when it cannot be reached within 5 seconds
  return health?.models[model] === "ready";
}

export async function checkVoiceNote(file: File, consent: boolean, baseUrl: string): Promise<Report> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("The file is larger than 25 MB.");
  return runAgent({
    kind: "voice",
    consent, // exactly what the user chose. When it is false, nothing is sent.
    hasFace: false,
    sha256: await sha256Hex(file),
    runners: { voice: serverRunners({ baseUrl, file, consent }).voice },
  });
}

export async function checkVideo(file: File, consent: boolean, hasFace: boolean, baseUrl: string): Promise<Report> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("The file is larger than 25 MB.");
  return runAgent({
    kind: "video",
    consent,
    hasFace, // with false, only the sound is checked
    sha256: await sha256Hex(file),
    runners: videoRunners({ baseUrl, file, consent }), // one upload, picture and sound scored separately
  });
}
```

What the server does:
- Uploads can be up to 25 MB. Videos must be 20 seconds or less. Voice clips must be 2 to 60 seconds, and only the first 12 seconds are scored.
- On the laptop it takes about 6 to 8 seconds per voice clip, and about 2 seconds per photo for the face test. It runs one check at a time: `serverHealth` gives `busy: true` while a check runs.
- The models load in the background after the server starts, the voice model first. Until a model is ready, `/health` shows `"not loaded"` or `"loading"` for it, and checks that need it fail.
- A video is sent once. The server scores 8 frames and the sound separately, and the higher score becomes the likelihood, so a real face cannot hide a fake voice.
- With `hasFace: false`, a video gets only the voice test.

When something goes wrong on the server (it cannot be reached, a model is still loading, the file is too big), the step only says "This test could not finish." The answer is then "Inconclusive" with "Check your connection and try again." The server's own message does not reach the report, so check the file size and `serverHealth` before you start.

### What a refusal looks like

Here is a voice note with `consent: false`. Nothing is sent. This is the report without `id`, `createdAt` and `sha256`:

```json
{
  "kind": "voice",
  "answer": "inconclusive",
  "likelihood": 0.5,
  "manipulation": null,
  "reason": "A test that could help needs your permission to send the voice note to our server.",
  "nextStep": "Allow the server test, or ask the person to join a live check.",
  "steps": [
    {
      "test": "voice",
      "why": "This test would help, but it sends the voice note to our server, and you did not allow that.",
      "result": {
        "id": "voice", "source": "real", "status": "skipped", "probability": null, "sign": "not_useful",
        "finding": "Skipped. This test sends the voice note to our server, and you did not allow that.", "ms": 0
      },
      "likelihoodAfter": 0.5
    }
  ]
}
```

A video with no consent lists both `face_swap` and `voice` as skipped. A photo with a face and no consent lists `face_swap` as skipped, after the tests that ran on the phone.

## 5. Live check

How it fits together:
1. The checker sends a link. The other person opens it and allows their camera.
2. Their video reaches the checker's phone over WebRTC.
3. `LiveTracker` watches that video **on the checker's phone**. Never run the tracker on the other person's phone, because they could fake its results.
4. The engine asks for three moves: look at the camera, turn the head, pass a hand across the face. Every instruction must reach the other person.

The engine has no WebRTC code. The server has a room for the setup messages: `wss://<server address>/room/<code>`. The code is 4 to 32 letters, digits or `-`, and a room holds two people at most. The server passes every text message (up to 64,000 characters) to the other person. It sends `{"type":"peer-joined"}` when the second person arrives and `{"type":"peer-left"}` when one leaves. It stores nothing.

```ts
// file: live-check.ts
// Live check on the checker's phone. The tracker watches the other person's video as it arrives over WebRTC.
import {
  LiveTracker,
  combinedLikelihood,
  liveRunners,
  runAgent,
  translate,
  type Frame,
  type Lang,
  type Report,
  type Runner,
  type TestId,
  type TestResult,
} from "@dfd/engine";

export interface LiveCheckOptions {
  /** The <video> that plays the other person's stream. */
  video: HTMLVideoElement;
  /** Show the instruction on this screen and send it to the other person. */
  say: (text: string) => void;
  /** Called after each move with its result and the likelihood so far. */
  onStep?: (result: TestResult, likelihood: number) => void;
  /** The other person's language for the instructions. */
  lang?: Lang;
}

const noFace = (): Frame => ({ t: performance.now(), face: null, yaw: null, handOverFace: false });

export async function runLiveCheck({ video, say, onStep, lang = "en" }: LiveCheckOptions): Promise<Report> {
  // The tracker needs a frame to look at.
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    await new Promise((resolve) => video.addEventListener("loadeddata", resolve, { once: true }));
  }
  const tracker = await LiveTracker.create({
    wasmBase: "/mediapipe", // no "/" at the end: MediaPipe adds it
    faceModelUrl: "/live-models/face_landmarker.task",
    handModelUrl: "/live-models/hand_landmarker.task",
  });
  // A move that runs past the time limit keeps going in the background for up to 20 seconds.
  // Once the report is made, ignore what it says and give it empty frames.
  let finished = false;
  const runners = liveRunners({
    observe: (withHands) => (finished ? noFace() : tracker.observe(video, withHands)),
    instruct: (text) => {
      if (!finished) say(translate(text, lang));
    },
  });
  try {
    return await runAgent({
      kind: "live",
      consent: false, // every live test runs on this phone; nothing goes to the model server
      hasFace: true,
      sha256: null, // there is no file to hash
      runners: onStep
        ? withProgress(runners, (result, likelihood) => {
            if (!finished) onStep(result, likelihood);
          })
        : runners,
    });
  } finally {
    finished = true;
    tracker.close();
  }
}

/** Wraps runners so the page hears each result as it arrives. The report at the end is still the answer. */
export function withProgress(
  runners: Partial<Record<TestId, Runner>>,
  onStep: (result: TestResult, likelihood: number) => void,
): Partial<Record<TestId, Runner>> {
  const seen: TestResult[] = [];
  const wrapped: Partial<Record<TestId, Runner>> = {};
  for (const id of Object.keys(runners) as TestId[]) {
    const run = runners[id];
    if (!run) continue;
    wrapped[id] = async () => {
      const result = await run();
      seen.push(result);
      onStep(result, combinedLikelihood(seen));
      return result;
    };
  }
  return wrapped;
}

/** Stops this phone's camera and the call. Both phones do this when the check ends, the call ends, or the page closes. */
export function stopCall(video: HTMLVideoElement, ownCamera: MediaStream | null, peer: RTCPeerConnection | null): void {
  ownCamera?.getTracks().forEach((track) => track.stop());
  video.pause();
  video.srcObject = null;
  peer?.close();
}
```

`liveRunners` takes a `LiveSession`. You supply three things:

| Field | What it must do |
|---|---|
| `observe(withHands)` | Return what the tracker sees right now: `tracker.observe(video, withHands)`. It is called about 10 times a second |
| `instruct(text)` | Show the instruction and send it to the other person. The texts are "Please look straight at the camera.", "Please turn your head slowly to one side, then back.", "Please pass your hand slowly across your face." and "Sorry, we did not see that. Please try once more." |
| `onFrames(test, frames)` | Optional. Numbers only, never images. It is only for recording our own team's sessions to fit the limits, which `dev/live.html` does. Leave it out of the product |

Timing:
- The whole live check has 60 seconds (`thresholds.LIVE_TIME_BUDGET_MS`). Photo, voice and video checks have 30 seconds (`thresholds.TIME_BUDGET_MS`).
- Each move waits up to 10 seconds, asks once more, waits 10 seconds again, then gives up. A move that was not done counts as "did not follow the instructions". That is a warning, not proof.
- The look move always comes first, then the head turn, then the hand.
- If a move is still running when the time is up, its step says "This test took too long and was stopped." But the move keeps running in the background until its own 20 seconds are up, and keeps calling `instruct` and `observe`. The example's `finished` flag keeps those late calls off the screen. Keep it.
- `runAgent` returns the report only at the end. To show the likelihood after each move (CLAUDE.md section 4), use `withProgress` from the example. The final report is still the answer.

Results:
- Every live result has `source: "sample"` until the limits are fitted on our recordings (`thresholds.LIVE.fitted` is `false`). For now, show "Sample" on every live report (rule 1). Never quote any live-check accuracy (CLAUDE.md section 9).
- Wait until the video has a frame before you start, as the example does. Otherwise MediaPipe has nothing to read.

Stopping the camera: when the check ends, the call ends or the page closes, each phone must stop its own camera and close the connection (`stopCall` in the example). In React, call it from the effect's cleanup too.

## 6. Caller check

### The link from the Android pop-up

```
<web address>/caller#n=<number>
```

- The page must live at `/caller` (for example `web/app/caller/page.tsx`).
- `<web address>` is what the user typed in the Android app's settings, without a `/` at the end.
- The number is URL-encoded: `+919876543210` arrives as `%2B919876543210`, and `URLSearchParams` decodes it.
- The number can be empty (`#n=`) when the caller hides it.
- Browsers never send the part after `#` to a server. Keep it that way: never put the number in a path, a query, a request, a log, analytics or storage. Read it in the browser, inside an effect, and then remove it from the address bar, as the example does.

### Inputs (`CallerInput`)

| Field | Values | Notes |
|---|---|---|
| `number` | string, optional | Only used for the 1600 rule. Leave it out when you do not have it |
| `claims` | `"bank"`, `"police_or_government"`, `"family_or_friend"`, `"company"`, `"other"` | Who they say they are |
| `asked` | any of `"otp"`, `"cvv_or_pin"`, `"card_number"`, `"money"`, `"install_app"`, `"open_link"`, `"stay_on_call"`, `"nothing"` | What they asked for |
| `detailsMatch` | `"yes"`, `"no"`, `"not_sure"` | The user compares what the caller said with their own bank app |

**Never ask the user to type a card number, OTP, CVV, PIN or credit limit, and never store one (rule 5).** The questions ask *whether* the caller asked for these things, never *what* they are. The user answers `detailsMatch` by looking at their own bank app. Our page never sees the details.

```ts
// file: caller-check.ts
// Caller check. Pure rules on the user's three answers: nothing is sent anywhere.
import { checkCaller, translateCaller, type CallerInput, type CallerResult, type Lang } from "@dfd/engine";

/**
 * The number the Android pop-up put after "#n=" in the address. Call it in the browser, inside an effect.
 * Browsers never send the part after "#" to a server. This then removes it from the address bar and history.
 */
export function takeNumberFromLink(): string | undefined {
  const n = new URLSearchParams(window.location.hash.slice(1)).get("n");
  if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  return n || undefined;
}

/** Keep the input and the result in memory only. */
export function answerCaller(input: CallerInput, lang: Lang = "en"): CallerResult {
  return translateCaller(checkCaller(input), lang);
}

export function example(): CallerResult {
  return answerCaller({
    number: takeNumberFromLink(), // optional: only used for the 1600 rule for banks
    claims: "bank",
    asked: ["otp", "stay_on_call"],
    detailsMatch: "not_sure",
  });
  // answer: "likely_scam"
  // reasons: ["They asked for an OTP. Your bank will never ask for one on a call.",
  //           "They asked you to stay on the call. Scammers do this so you cannot check. You can hang up."]
  // nextStep: "Hang up and call the number printed on your card."
}
```

### The result

- `answer` is `"likely_scam"` or `"cannot_confirm"`. There is no "genuine" answer, because correct details prove nothing.
- `reasons` are plain sentences: scam signs first, then warnings. Show all of them.
- `nextStep` is always "Hang up and call the number printed on your card."
- The wording for the two answers on screen is not decided yet. Ask Charan. Never use "genuine", "safe", "verified", "real" or "Spam".

### Rules

- Show the caller result apart from any fake result (rule 4), because a real human voice can still be a scammer. `runAgent` never fills `Report.caller`. If you keep both in one object, keep the fake answer in `answer` and the caller result in `caller`, and never work one out from the other.
- Never show "Spam" for an incoming call (rule 10).

## 7. Showing a report

### Fields (`Report`)

| Field | What it is |
|---|---|
| `answer` | `likely_manipulated`, `no_sign_found` or `inconclusive` |
| `likelihood` | 0 to 1: the chance of manipulation after all the tests |
| `manipulation` | `ai_made_image`, `face_swap`, `ai_voice` or `null`. Only set with `likely_manipulated`. `reason` already says it in words |
| `reason` | Why this answer. One or two plain sentences |
| `nextStep` | One thing to do now |
| `steps` | The step log, in order: `test`, `why` (why the agent picked it), `result` and `likelihoodAfter` |
| `steps[].result` | `status` (`done`, `skipped` or `failed`), `source` (`real` or `sample`), `finding` (one plain sentence), `probability`, `sign` and `ms` |
| `sha256` | SHA-256 of the original file. `null` for a live check |
| `id`, `kind`, `createdAt` | A random id; `photo`, `voice`, `video` or `live`; an ISO time |

### The three answers, word for word (CLAUDE.md section 3)

| `answer` | Show |
|---|---|
| `likely_manipulated` | Likely manipulated |
| `no_sign_found` | No sign of manipulation found |
| `inconclusive` | Inconclusive, always with `reason` and `nextStep` |

```ts
// file: report-view.ts
// Turns a Report into the words a page shows, in English, Telugu or Hindi.
import { translate, translateReport, type Answer, type Lang, type Report, type Step, type TestResult } from "@dfd/engine";
import { sampleReports } from "@dfd/contract/samples";

/** The only three answers, word for word (CLAUDE.md section 3). */
export const ANSWER_LABEL: Record<Answer, string> = {
  likely_manipulated: "Likely manipulated",
  no_sign_found: "No sign of manipulation found",
  inconclusive: "Inconclusive",
};

/** A step whose result does not come from a real model yet. Show the word "Sample" next to it. */
export const isSample = (step: Step): boolean => step.result.source === "sample";

export interface StepView {
  why: string;
  finding: string;
  status: TestResult["status"];
  sample: boolean;
  likelihoodAfter: number;
}

export interface ReportView {
  answer: string;
  /** "Sample" in the chosen language when any step is a sample, otherwise null. Show it next to the answer. */
  sample: string | null;
  likelihood: number; // 0 to 1
  reason: string;
  nextStep: string;
  steps: StepView[];
  sha256: string | null;
  createdAt: string;
}

export function viewReport(report: Report, lang: Lang = "en"): ReportView {
  const r = translateReport(report, lang); // a draft: Telugu and Hindi still need a speaker's check
  return {
    answer: translate(ANSWER_LABEL[r.answer], lang),
    sample: r.steps.some(isSample) ? translate("Sample", lang) : null,
    likelihood: r.likelihood,
    reason: r.reason,
    nextStep: r.nextStep,
    steps: r.steps.map((s) => ({
      why: s.why,
      finding: s.result.finding,
      status: s.result.status,
      sample: isSample(s),
      likelihoodAfter: s.likelihoodAfter,
    })),
    sha256: r.sha256,
    createdAt: r.createdAt,
  };
}

// Build your screens with the sample reports before the real tests are connected. Every step in them is a sample.
export const preview: ReportView = viewReport(sampleReports.inconclusive, "te");
```

### Rules for the report screen

- **Sample.** If a step's `result.source` is `"sample"`, show the word "Sample" next to it. If any step is a sample, also show "Sample" next to the answer and the likelihood. Right now every live result is a sample, and so is everything in `@dfd/contract/samples`.
- **Words.** Never say "real", "genuine", "authentic", "safe", "verified" or "Spam" about media or a caller, in any language. "No sign of manipulation found" does not mean "real". The engine's own sentences already follow this rule, and your page's own words must follow it too.
- **Reason and next step.** Show both for every answer, not only for Inconclusive.
- **Show `finding`, not `sign`.** The sign names (`strong_fake` and the rest) are for code, not for people.
- **Hash.** Show `sha256`, so someone can check later that the file has not changed. It is not legal proof (CLAUDE.md section 15).
- **Telugu and Hindi.** `translateReport(report, "te")` or `translateReport(report, "hi")` gives back the same report with its words translated. The answers, numbers, ids and the hash stay as they are. A sentence with no translation stays in English. The tables are a **draft**: a Telugu speaker and a Hindi speaker on the team must check them before the demo. `translate(text, lang)` does one sentence. The answer labels, "Sample" and the live instructions are all in the tables.
- An AI writing model (Gemini) may only reword `reason`, `nextStep` and the findings. It never changes the answer, the likelihood or the steps. If it fails, show the engine's words (rule 8). Ask Charan before adding it.
- The engine does not make PDFs.

## 8. Rules a page must never break

1. Never invent a result. Show "Sample" whenever a result's `source` is `"sample"`. (CLAUDE.md rule 1)
2. Never say something is real, and never say a caller is genuine. Do not say "safe" or "verified" either. (Rule 2)
3. Use only the three answers, with their exact words. Inconclusive always shows its reason and next step. (Rule 3)
4. Show the caller result apart from the fake result. Never merge them. (Rule 4)
5. Never ask for or store card numbers, OTPs, CVVs, PINs or credit limits. (Rule 5)
6. Never keep uploaded media. Do not store it, and send it nowhere except the model server, with consent. Do not log or store phone numbers. (Rule 6)
7. Media goes to the server only after the user agrees. Ask first, pass `consent` exactly as the user chose, and never default it to `true`. (Rule 7)
8. The answer comes from the engine. An AI may only reword it. (Rule 8)
9. Test faces and voices come only from our own team, with consent. (Rule 9)
10. Never show "Spam" for an incoming call. (Rule 10)

## 9. Not tried yet

- No page has run the engine inside Next.js. The photo worker (`new Worker(new URL("./worker.ts", import.meta.url))`), the onnxruntime files and MediaPipe have only run on the Vite dev server (`npm run dev -w @dfd/dev`, pages `/photo.html` and `/live.html`). If something fails to load in Next.js, compare with those pages first.
- The project folder uses TypeScript 7, which does not have the older programmable interface. If `next build` fails while it checks types, giving `web` its own TypeScript 5 (in `web`'s `devDependencies`) may fix it. This has not been tried.
- The photo check has not run on a phone yet. The live check has not run with a real person. The room has not been tried through the Cloudflare tunnel.
- On a phone, the camera needs HTTPS. `next dev --experimental-https` serves your dev site over HTTPS with a self-signed certificate.
