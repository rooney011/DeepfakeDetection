# Engine guide for the web app

For Pavan. It shows how the Next.js pages call the engine: what to call, what comes back, and the rules every page must follow. There is no design advice here, because how things look is up to you (CLAUDE.md section 12).

The engine is plain TypeScript in `engine/` and runs in the browser. The shared types live in `contract/`. Two working pages already call the engine: `dev/photo.ts` and `dev/live.ts`.

Every TypeScript example below was type-checked against the engine on the evening of 22 December 2026, after the fix batch. None of them has run inside Next.js yet (section 9).

## What the engine gives you

| Call | What it does | Where it runs |
|---|---|---|
| `PhotoModel.load` | Loads the photo model once, in a Web Worker | Browser. Needs the network the first time only |
| `preparePhoto` | Turns a photo file into the model's input | Browser |
| `photoRunners` | The quality, photo and stability tests | Browser |
| `serverRunners`, `videoRunners` | The face-swap and voice tests | Model server, only with consent |
| `serverHealth` | Tells you if the server is up and which models are loaded | Network |
| `LiveTracker`, `liveRunners` | The three live-check moves | Browser |
| `runAgent` | Picks tests, runs them and returns a `Report`. Can be stopped, and tells you about each step | Browser |
| `checkCaller`, `isBankNumber` | The caller rules, which return a `CallerResult`, and the 1600 number rule on its own | Anywhere (pure) |
| `sha256Hex` | SHA-256 of the original file | Anywhere |
| `ANSWER_LABELS`, `isSample` | The three answers word for word, and whether a report must show "Sample" | Anywhere (pure) |
| `PlainError`, `isPlainError` | An error whose message is a plain sentence a person may read | Anywhere |
| `translate`, `translateReport`, `translateCaller` | Telugu and Hindi words (draft) | Anywhere (pure) |

`@dfd/engine` also exports every type from `contract/` (`Report`, `Step`, `TestResult`, `Answer`, `CallerInput`, `CallerResult` and the rest). Pages do not need its lower-level pieces: `decide` (its input has an optional `stopped`), `combinedLikelihood(results, kind?)`, `channelsFor(kind)`, `thresholds` and the live fitting tools.

### Stopping, progress and errors

These work the same way in every check.

- **`signal`**, in `runAgent`'s input: abort it to stop the check, for example when someone hangs up or the user leaves the page. The test running then fails with "This test could not finish.", no other test starts, and `runAgent` still returns a report. That report is Inconclusive, usually with "Some tests could not finish, so there is not enough to go on.", unless the evidence had already confirmed a fake.
- **`onStep(step, likelihood)`**, in `runAgent`'s input: called after each step is recorded, skipped steps included, before the next test starts. Use it to show the likelihood as it changes. Errors thrown in it are ignored. The final report is still the answer.
- **A test that fails** does not make `runAgent` throw. It becomes a step with `status: "failed"`. Its `finding` is the test's own sentence when the test threw a `PlainError` (the server tests always do, section 4). Any other error gives "This test could not finish."
- **`isPlainError(error)`** tells you that an error's message is such a sentence. Show it with `translate(error.message, lang)`.
- **If you ever write your own test:** a `Runner` is `(signal?: AbortSignal) => Promise<TestResult>`. The agent aborts the signal when the test's time is up or the check is stopped. The runner should then stop its work and show no more prompts, frames or uploads. A runner may ignore the signal: the agent moves on either way. To show a sentence as the finding, throw `new PlainError(sentence)`. The sentence must have Telugu and Hindi entries in `engine/src/i18n/`, so ask Charan to add them.
- The server tests ignore the signal: an upload already under way carries on, and the agent ignores its answer.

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
- `LiveTracker` asks MediaPipe for `vision_wasm_internal.js` and `.wasm` in the folder you pass as `wasmBase`. `/mediapipe` and `/mediapipe/` both work: the engine removes a `/` at the end, because MediaPipe adds its own.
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
- The worker keeps the model in the browser's Cache API store `dfd-models`. Each time it loads, it asks the site whether the file has changed: a HEAD request with a 5-second limit, which compares `ETag` and `Last-Modified` (and `Content-Length`) with the saved copy.
  - Same file: it uses the saved copy.
  - Changed, or the site sends neither `ETag` nor `Last-Modified`: it downloads the file again and replaces the copy.
  - The network fails, or the answer is not the model: it uses the saved copy, so airplane mode still works.
  - It never saves a `text/html` answer or a file under 1 MB.
- So the site must send `ETag` or `Last-Modified` with the model. Without them, the 24 MB file is downloaded again on every page load while online. Look at the model's response headers on the live site to check.
- When the model changes, you can keep its address: the next online load picks up the new file. Changing the address (`/models/photo_model_int8.onnx?v=2`) still works, but is no longer needed.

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

To run a photo check in airplane mode, the phone must already have the pages and their scripts (the worker's script too), the two `/ort/` files, and the model. The worker caches the model itself: offline, its check for a newer copy fails, at once or after 5 seconds on a bad connection, and it uses the saved copy. Caching the rest is your PWA's job. If you precache with Workbox, or a tool built on it, raise its file size limit: by default Workbox skips files over 2 MB, and the `.wasm` file is 30 MB.

## 3. Photo check

```ts
// file: photo-check.ts
// Photo check. The quality, photo and stability tests run on the phone.
// Only the face-swap test uses the server, and only with consent.
import {
  PhotoModel,
  isPlainError,
  photoRunners,
  preparePhoto,
  runAgent,
  serverRunners,
  sha256Hex,
  translate,
  type Lang,
  type Report,
  type Runner,
  type Step,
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
  /** Abort it to stop the check, for example when the user leaves the page. A report still comes back. */
  signal?: AbortSignal;
  /** Called after each step with the likelihood so far. */
  onStep?: (step: Step, likelihood: number) => void;
}

export async function checkPhoto({ file, hasFace, consent, serverUrl, signal, onStep }: PhotoInput): Promise<Report> {
  const sha256 = await sha256Hex(file); // the file as the user picked it, before any change
  const prepared = await preparePhoto(file); // throws a PlainError if this browser cannot open the file
  const runners: Partial<Record<TestId, Runner>> = { ...photoRunners(prepared, await photoModel()) };
  if (hasFace && consent) {
    // Always add it when it applies. Offline it fails, and the step says why.
    // If you leave it out, the step log shows face_swap as failed and the answer is Inconclusive.
    runners.face_swap = serverRunners({ baseUrl: serverUrl, file, consent }).face_swap;
  }
  return runAgent({ kind: "photo", consent, hasFace, sha256, runners, signal, onStep });
}

/**
 * Words to show when checkPhoto throws, in the user's language. It throws only when the photo cannot be
 * opened (preparePhoto) or the model cannot be loaded (PhotoModel.load). A test that fails gives a report instead.
 */
export function photoErrorWords(error: unknown, lang: Lang = "en"): string {
  if (isPlainError(error)) return translate(error.message, lang); // "This photo could not be opened in this browser."
  const message = error instanceof Error ? error.message : "";
  // PhotoModel.load: "Could not load the photo model (404)." and the like. Other messages are not meant for people.
  if (message.startsWith("Could not load the photo model")) return translate(message, lang);
  return translate("This test could not finish.", lang);
}
```

You get back a `Report` (section 7).

- `PhotoModel.load` is slow the first time, because it downloads 24 MB. Start it as soon as the page opens. `model.backend` is `"webgpu"` or `"wasm"`. Scores can differ from the Python reference by up to 0.09 on most test photos, and by up to 0.14 on one 24-megapixel photo, because the int8 model behaves a little differently on each runtime.
- Pass the file exactly as the user picked it. Do not resize or compress it first: the preparation must start from the original, and the hash must be of the original.
- `sha256Hex(file)` hashes the original file, before any change.
- `preparePhoto` throws a `PlainError` with "This photo could not be opened in this browser." when the browser cannot decode the file, or gives back only zeros (an iPhone browser can do that with a very large photo). It reads the photo in strips, never on one canvas the size of the whole photo. This has not been tried on an iPhone yet.
- `PhotoModel.load` fails when the model or the `/ort/` files cannot be loaded. When the model file is the problem, the message is "Could not load the photo model (404).", "(text/html).", "(512 B)." or the browser's own network message in the brackets. A failed load stops its worker.
- Neither failure gives a report. Catch both and show `photoErrorWords(error, lang)` from the example.
- `model.close()` stops the worker. Scores still waiting, and every later `score()`, then fail ("The photo model is not loaded."). The example keeps one model for the whole visit, so it never closes it.
- `runAgent` does not throw when a test fails ("Stopping, progress and errors" above).
- Order of tests: quality first, then the photo test. Next comes stability, but only when the photo score is above 0.8, and then face swap, but only with `hasFace` and `consent`. The check stops early if the photo is too small or too blurred, or once two tests agree on a fake and the likelihood is 0.90 or more.
- If the stability test cancels the photo sign, the answer is Inconclusive with "The tests found no clear sign either way." If the quality check itself crashes, the reason is "Some tests could not finish, so there is not enough to go on.", not that the photo is too small or blurred.

### `hasFace`

The engine cannot find faces in a photo yet, so the page has to tell it.

| `hasFace` | `consent` | What happens |
|---|---|---|
| `false` | either | No face-swap test. A full answer is possible, offline too |
| `true` | `false` | The face-swap test is listed as skipped. The answer can be "Likely manipulated" or "Inconclusive", never "No sign of manipulation found" (CLAUDE.md section 5) |
| `true` | `true` | Add the face-swap runner, as in the example. The server looks for the face. If it finds none, the step says "No face was found in this photo." and the answer cannot be "No sign of manipulation found". If you forget the runner, the step log shows `face_swap` as failed ("This test could not finish.") and the answer is Inconclusive, never "No sign of manipulation found" |

If you are not sure, `true` is the careful choice: it can never give a wrong "No sign of manipulation found".

### Offline

- No face: the full check runs, the same as online.
- Face, no consent: as in the table above.
- Face, with consent: the face-swap step fails with "Could not reach the model server. Check the connection and the server address.", and the answer is "Inconclusive" with the next step "Check your connection and try again." The one exception: if the photo and stability tests already gave "Likely manipulated", the server is never called.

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
import { PlainError, runAgent, serverHealth, serverRunners, sha256Hex, videoRunners, type Report } from "@dfd/engine";

/** The server's upload limit (server/app/thresholds.py). The server refuses a bigger file only after the upload. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** The server's own sentence for it. It has Telugu and Hindi entries, so show it with translate(). */
const TOO_BIG = "The file is larger than 25 MB.";

/** Is the server reachable, and is the model this check needs ready? Ask this before you offer the check. */
export async function serverCanCheck(baseUrl: string, model: "voice" | "face"): Promise<boolean> {
  const health = await serverHealth(baseUrl); // null when it cannot be reached within 5 seconds
  return health?.models[model] === "ready";
}

export async function checkVoiceNote(file: File, consent: boolean, baseUrl: string, signal?: AbortSignal): Promise<Report> {
  if (file.size > MAX_UPLOAD_BYTES) throw new PlainError(TOO_BIG);
  return runAgent({
    kind: "voice",
    consent, // exactly what the user chose. When it is false, nothing is sent.
    hasFace: false,
    sha256: await sha256Hex(file),
    runners: { voice: serverRunners({ baseUrl, file, consent }).voice },
    signal, // abort to stop waiting; the report still comes back
  });
}

export async function checkVideo(
  file: File,
  consent: boolean,
  hasFace: boolean,
  baseUrl: string,
  signal?: AbortSignal,
): Promise<Report> {
  if (file.size > MAX_UPLOAD_BYTES) throw new PlainError(TOO_BIG);
  return runAgent({
    kind: "video",
    consent,
    hasFace, // with false, only the sound is checked, and the answer stays Inconclusive
    sha256: await sha256Hex(file),
    runners: videoRunners({ baseUrl, file, consent }), // one upload, picture and sound scored separately
    signal,
  });
}
```

What the server does:
- Uploads can be up to 25 MB.
- A photo for the face test can have at most 60 million pixels. A bigger one is refused with "This photo is too large. Please send a smaller copy."
- Videos must be 20 seconds or less. The server reads the length from the file's header, and refuses a video whose header gives none with "Could not read this video."
- Voice clips must be 2 to 60 seconds, and only the first 12 seconds are scored. A clip that is too short, too long or silent is not an error: the voice step finishes with no usable sign and says why, for example "This clip is 75.0 s long. Please upload a clip between 2 and 60 seconds."
- On the laptop it takes about 6 to 8 seconds per voice clip, and about 2 seconds per photo for the face test. It runs one check at a time: `serverHealth` gives `busy: true` while a check runs. `/health` answers even while other checks wait their turn, so a busy server still shows as reachable.
- The models load in the background after the server starts, the voice model first. Until a model is ready, `/health` shows `"not loaded"` or `"loading"` for it, and checks that need it fail.
- A video is sent once. The server scores 8 frames and the sound separately, and the higher score becomes the likelihood, so a real face cannot hide a fake voice. `videoRunners` sends one request per check. If the same runners are used again after a failure, they send a new request; a good answer is reused.
- Picture and sound each start at 50%. So a video stays Inconclusive, never "No sign of manipulation found", until something scores its frames: with `hasFace: false`, or when the server finds no face, only the sound is scored. A fake voice still raises the likelihood, because the higher of the two wins.

When something goes wrong, the failed step's `finding` says what, in a plain sentence that has Telugu and Hindi entries:
- From the engine: "Could not reach the model server. Check the connection and the server address.", "The model server took too long to answer.", "The model server sent an answer we could not read.", "No server address is set." and "Media is sent to our server only after you agree. Nothing was sent."
- From the server: "The file is larger than 25 MB.", "The file is empty.", "This photo is too large. Please send a smaller copy.", "Could not read this image.", "Could not read this video.", "This video is 34 seconds long. Please send one of 20 seconds or less." and "The voice test is not ready yet (loading). Try again in a minute." (the same for the face test).
- Any other server message becomes "The model server could not check this file (error 500)." with the real error number. The message itself stays in the error's `cause`, which the report does not show.

The answer is then "Inconclusive" with "Some tests could not finish, so there is not enough to go on." and "Check your connection and try again.", even when the connection was fine. So show the failed step's finding next to it. Checking the file size and `serverHealth` before you start still saves the user a wait.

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

The engine has no WebRTC code. The server has a room for the setup messages: `wss://<server address>/room/<code>`. The code is 4 to 32 letters, digits or `-`, and a room holds two people at most. The server refuses a third person's connection (HTTP 403), so their WebSocket closes at once. The server passes every text message (up to 64,000 characters) to the other person. It sends `{"type":"peer-joined"}` when the second person arrives and `{"type":"peer-left"}` when one leaves: exactly once per person who leaves, also when the server finds a dead connection while passing a message on. It stores nothing.

```ts
// file: live-check.ts
// Live check on the checker's phone. The tracker watches the other person's video as it arrives over WebRTC.
import { LiveTracker, liveRunners, runAgent, translate, type Lang, type Report, type Step } from "@dfd/engine";

export interface LiveCheckOptions {
  /** The <video> that plays the other person's stream. */
  video: HTMLVideoElement;
  /** Show the instruction on this screen and send it to the other person. */
  say: (text: string) => void;
  /** Called after each move with its step and the likelihood so far. */
  onStep?: (step: Step, likelihood: number) => void;
  /** Abort it when either person hangs up or the page closes. The check stops at once and still gives a report. */
  signal?: AbortSignal;
  /** The other person's language for the instructions. */
  lang?: Lang;
}

export async function runLiveCheck({ video, say, onStep, signal, lang = "en" }: LiveCheckOptions): Promise<Report> {
  // Not needed to avoid a crash, but the first move goes better once the video shows something.
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && !signal?.aborted) {
    await new Promise((resolve) => {
      video.addEventListener("loadeddata", resolve, { once: true });
      signal?.addEventListener("abort", resolve, { once: true }); // a hang-up before the first frame
    });
  }
  const tracker = await LiveTracker.create({
    wasmBase: "/mediapipe", // "/mediapipe/" works too
    faceModelUrl: "/live-models/face_landmarker.task",
    handModelUrl: "/live-models/hand_landmarker.task",
  });
  try {
    return await runAgent({
      kind: "live",
      consent: false, // every live test runs on this phone; nothing goes to the model server
      hasFace: true,
      sha256: null, // there is no file to hash
      // One liveRunners call per check: the head turn is measured from where the head rested in the look move.
      // Once a move's time is up or the signal is aborted, nothing calls observe or instruct again.
      runners: liveRunners({
        observe: (withHands) => tracker.observe(video, withHands),
        instruct: (text) => say(translate(text, lang)),
      }),
      signal,
      onStep,
    });
  } finally {
    tracker.close();
  }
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
- If a move is still running when the time is up, its step says "This test took too long and was stopped." The move stops then: nothing calls `observe`, `instruct` or `onFrames` after that.
- `runAgent` returns the report only at the end. To show the likelihood after each move (CLAUDE.md section 4), pass `onStep`, as the example does. The final report is still the answer.

The moves:
- Call `liveRunners` once per check, and pass its three runners together, as the example does. The head turn is measured from where the head rested during the look move, and those three runners keep that between them. So a camera off to one side does not make the person repeat a real turn, and a head held at an angle does not pass without turning.
- The hand move ends only when the face has been seen clear of the hand for 3 frames in a row (`thresholds.LIVE.handClearFrames`). A face that vanishes under the hand does not end it.

Hanging up:
- Make one `AbortController` per check and pass its `signal`. Abort it when either person hangs up, the call drops or the page closes, then call `stopCall` from the example.
- The move running then stops at once and fails ("This test could not finish."). No other move starts, and nothing calls `observe`, `instruct` or `onFrames` again. `runLiveCheck` still returns a report: Inconclusive, usually with "Some tests could not finish, so there is not enough to go on.", unless the evidence had already confirmed a fake.

Results:
- Every live result has `source: "sample"` until the limits are fitted on our recordings (`thresholds.LIVE.fitted` is `false`). For now, show "Sample" on every live report (rule 1). Never quote any live-check accuracy (CLAUDE.md section 9).
- While the video has no frame yet, `observe` gives a frame with no face, and frames before the first face are not counted as glitches. So starting early does not crash or count against the person. Waiting for `loadeddata`, as the example does, is still a good idea.
- If MediaPipe itself fails during a check, that move and every later move fail ("This test could not finish."). The tracker cannot be used again: start a new check, which makes a new `LiveTracker`.
- If `LiveTracker.create` fails (for example the `/mediapipe/` or `/live-models/` files are missing), `runLiveCheck` throws and there is no report. Catch it and tell the user.

Stopping the camera: when the check ends, the call ends or the page closes, each phone must stop its own camera and close the connection (`stopCall` in the example). In React, call it from the effect's cleanup too, after aborting the check's signal.

## 6. Caller check

### The link from the Android pop-up

```
<web address>/caller#n=<number>
```

- The page must live at `/caller` (for example `web/app/caller/page.tsx`).
- `<web address>` is what the user typed in the Android app's settings. It always starts with `http://` or `https://`, without a `/` at the end. The app adds `https://` when the user leaves it out, refuses anything else (including an address whose host has no dot), and saves the scheme in lower case.
- The number is URL-encoded: `+919876543210` arrives as `%2B919876543210`, and `URLSearchParams` decodes it.
- The number can be empty (`#n=`) when the caller hides it.
- Browsers never send the part after `#` to a server. Keep it that way: never put the number in a path, a query, a request, a log, analytics or storage. Read it in the browser, inside an effect, and then remove it from the address bar, as the example does.

### Inputs (`CallerInput`)

| Field | Values | Notes |
|---|---|---|
| `number` | string, optional | Only used for the 1600 rule (below). Leave it out when you do not have it |
| `claims` | `"bank"`, `"police_or_government"`, `"family_or_friend"`, `"company"`, `"other"` | Who they say they are |
| `asked` | any of `"otp"`, `"cvv_or_pin"`, `"card_number"`, `"money"`, `"install_app"`, `"open_link"`, `"stay_on_call"`, `"nothing"` | What they asked for |
| `detailsMatch` | `"yes"`, `"no"`, `"not_sure"` | The user compares what the caller said with their own bank app |

The 1600 rule: when the caller says they are a bank and you pass the number, the result warns unless it is a 1600 number. It counts as one only when, after keeping the digits 0 to 9 and removing a leading `00`, the `91` of a 12-digit number or the `0` of an 11-digit number, it is 1600 followed by exactly 6 more digits. `isBankNumber(number)` gives the same answer, and the Android pop-up uses the same rule. So a +1 600 number, or a 1600 number that is too short or too long, gets the warning.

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
  // With no number in the link:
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

`ANSWER_LABELS` holds these words, so you do not need to type them again.

When each answer is given (CLAUDE.md section 5), useful when you test your screens:
- "Likely manipulated": a likelihood of 0.90 or more, and a second test agrees.
- "No sign of manipulation found": a likelihood of 0.10 or less, and every test that applies ran and gave a result. With a face, that includes the face-swap test.
- Both limits include the edge: 0.90 and 0.10 themselves count, with an allowance of 0.000000001 for rounding.
- Everything else is "Inconclusive".

```ts
// file: report-view.ts
// Turns a Report into the words a page shows, in English, Telugu or Hindi.
// ANSWER_LABELS holds the only three answers, word for word (CLAUDE.md section 3).
// isSample(report) is true when any step's result does not come from a real model yet.
import { ANSWER_LABELS, isSample, translate, translateReport, type Lang, type Report, type TestResult } from "@dfd/engine";
import { sampleReports } from "@dfd/contract/samples";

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
    answer: translate(ANSWER_LABELS[r.answer], lang),
    sample: isSample(r) ? translate("Sample", lang) : null,
    likelihood: r.likelihood,
    reason: r.reason,
    nextStep: r.nextStep,
    steps: r.steps.map((s) => ({
      why: s.why,
      finding: s.result.finding,
      status: s.result.status,
      sample: s.result.source === "sample", // show "Sample" next to this step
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

- **Sample.** If a step's `result.source` is `"sample"`, show the word "Sample" next to it. If any step is a sample (`isSample(report)`), also show "Sample" next to the answer and the likelihood. Right now every live result is a sample, and so is everything in `@dfd/contract/samples`.
- **Words.** Never say "real", "genuine", "authentic", "safe", "verified" or "Spam" about media or a caller, in any language. "No sign of manipulation found" does not mean "real". The engine's own sentences already follow this rule, and your page's own words must follow it too.
- **Reason and next step.** Show both for every answer, not only for Inconclusive.
- **Show `finding`, not `sign`.** The sign names (`strong_fake` and the rest) are for code, not for people.
- **Hash.** Show `sha256`, so someone can check later that the file has not changed. It is not legal proof (CLAUDE.md section 15).
- **Telugu and Hindi.** `translateReport(report, "te")` or `translateReport(report, "hi")` gives back the same report with its words translated. The answers, numbers, ids and the hash stay as they are. A sentence with no translation stays in English. The tables are a **draft**: a Telugu speaker and a Hindi speaker on the team must check them before the demo. `translate(text, lang)` does one sentence. The answer labels, "Sample", the live instructions, the photo and model errors, and every server sentence in section 4 are all in the tables.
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
- The photo check has not run on a phone yet. Reading photos in strips has not been tried on an iPhone.
- The check for a newer photo model needs the site to send `ETag` or `Last-Modified`. Nobody has checked what Vercel sends yet.
- The live check has not run with a real person. Stopping on hang-up is covered by the engine's tests only.
- The room works with real WebSocket clients on the laptop server, but has not been tried through the Cloudflare tunnel.
- On a phone, the camera needs HTTPS. `next dev --experimental-https` serves your dev site over HTTPS with a self-signed certificate.
