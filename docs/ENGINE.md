# Engine guide for the web app

For Pavan. It shows how the Next.js pages call the engine: what to call, what comes back, and the rules every page must follow. There is no design advice here, because how things look is up to you (CLAUDE.md section 12).

The engine is plain TypeScript in `engine/` and runs in the browser. The shared types live in `contract/`. Four plain dev pages already call the engine, and you can copy from them: `dev/photo.ts` (photo test), `dev/live.ts` (live check on this laptop's camera), `dev/call.ts` (live check over a call between two devices) and `dev/face.ts` (face finder and `checkPhoto`). They are for testing only, never part of the product.

Every TypeScript example below was type-checked against the engine late on 22 December 2026, after the live call and the face finder were added. None of them has run inside Next.js yet (section 9).

## What the engine gives you

| Call | What it does | Where it runs |
|---|---|---|
| `PhotoModel.load` | Loads the photo model once, in a Web Worker | Browser. Needs the network the first time only |
| `FaceFinder` | Finds faces in a photo, so the engine knows whether the face-swap test applies. The photo is never sent | Browser. Needs the network the first time only |
| `checkPhoto` | The whole photo check in one call: hash, preparation, face search, tests, report | Browser, plus the model server only with a face and consent |
| `preparePhoto`, `photoRunners` | The pieces `checkPhoto` uses: the model's input, and the quality, photo and stability tests | Browser |
| `serverRunners`, `videoRunners` | The face-swap and voice tests | Model server, only with consent |
| `serverHealth` | Tells you if the server is up and which models are loaded | Network |
| `makeRoomCode`, `joinCall` | A two-person video call between two browsers, set up through the model server's room | Browser. The video goes straight from phone to phone |
| `remoteLiveSession`, `onInstruction` | Runs the live check over that call, and shows its instructions on the other phone | Browser |
| `LiveTracker`, `liveRunners` | Face and hand tracking, and the three live-check moves | Browser |
| `runAgent` | Picks tests, runs them and returns a `Report`. Can be stopped, and tells you about each step | Browser |
| `checkCaller`, `isBankNumber` | The caller rules, which return a `CallerResult`, and the 1600 number rule on its own | Anywhere (pure) |
| `sha256Hex` | SHA-256 of the original file | Anywhere |
| `ANSWER_LABELS`, `isSample` | The three answers word for word, and whether a report must show "Sample" | Anywhere (pure) |
| `PlainError`, `isPlainError` | An error whose message is a plain sentence a person may read | Anywhere |
| `translate`, `translateReport`, `translateCaller` | Telugu and Hindi words (draft) | Anywhere (pure) |

`@dfd/engine` also exports every type from `contract/` (`Report`, `Step`, `TestResult`, `Answer`, `CallerInput`, `CallerResult` and the rest). Pages do not need its lower-level pieces: `decide` (its input has an optional `stopped`), `combinedLikelihood(results, kind?)`, `channelsFor(kind)`, `thresholds`, `roomUrl` and the live fitting tools.

### Stopping, progress and errors

These work the same way in every check.

- **`signal`**, in `runAgent`'s input: abort it to stop the check, for example when someone hangs up or the user leaves the page. The test running then fails with "This test could not finish.", no other test starts, and `runAgent` still returns a report. That report is Inconclusive, usually with "Some tests could not finish, so there is not enough to go on.", unless the evidence had already confirmed a fake. In a live check, a stop whose reason is `new PlainError("The other person left the call.")` gives a warning reason instead (see the live call section).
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

Import the engine only in client components (`"use client"`). Call it from event handlers or effects, never during rendering. `PhotoModel.load`, `FaceFinder`, `checkPhoto`, `preparePhoto`, `joinCall` and `LiveTracker` need a browser.

## 2. Files the site must serve

| File | Get it from | Serve it at | Needed for | Required |
|---|---|---|---|---|
| `photo_model_int8.onnx` (24 MB) | `models/` on Charan's laptop. It is not in git | `/models/photo_model_int8.onnx` | Photo check | Yes |
| `ort-wasm-simd-threaded.jsep.mjs` and `ort-wasm-simd-threaded.jsep.wasm` (30 MB) | `node_modules/onnxruntime-web/dist/` | `/ort/` | Photo check | Yes, both |
| `vision_wasm_internal.js` and `vision_wasm_internal.wasm` | `node_modules/@mediapipe/tasks-vision/wasm/` | `/mediapipe/` | Live check, and the face finder in the photo check | Yes, both |
| `face_landmarker.task` (3.6 MB) | Google's MediaPipe model store (commands below) | `/live-models/` | Live check, and the face finder in the photo check | Yes |
| `hand_landmarker.task` (7.8 MB) | Google's MediaPipe model store (commands below) | `/live-models/` | Live check | Yes |
| `c2pa_bg.wasm` (9.3 MB) and `c2pa-trust-list.pem` (49 KB) | `node_modules/@contentauth/c2pa-web/dist/resources/` and `engine/src/checks/` | `/engine-files/c2pa/` on the website | Origin label test (photo and video) | For the origin test. `web/scripts/copy-engine-files.mjs` copies both |

Next.js serves everything in `web/public/` from `/`, so `web/public/models/photo_model_int8.onnx` is served at `/models/photo_model_int8.onnx`. You can pick other addresses, as long as you pass the same ones to the engine. The addresses above are the ones the dev server uses.

Why exactly these files:
- The photo worker imports `onnxruntime-web`. Its default build loads only the `jsep` pair, from the folder you pass as `wasmPaths`. The other files in `dist/` are not used. Copy the pair from the installed package every time, so it always matches the code (version 1.31.1 today).
- `LiveTracker` and `FaceFinder` ask MediaPipe for `vision_wasm_internal.js` and `.wasm` in the folder you pass as `wasmBase`. `/mediapipe` and `/mediapipe/` both work: the engine removes a `/` at the end, because MediaPipe adds its own.
- `LiveTracker.create` loads both `.task` files at the start, before the hand move. `FaceFinder.create` loads only `face_landmarker.task`.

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

To run a photo check in airplane mode, the phone must already have the pages and their scripts (the worker's script too), the two `/ort/` files, the model, the two `/mediapipe/` files and `face_landmarker.task`. The worker caches the model itself: offline, its check for a newer copy fails, at once or after 5 seconds on a bad connection, and it uses the saved copy. Caching the rest is your PWA's job. If the face finder's files are missing offline, the check still runs, but it acts as if the photo shows a face, so it cannot answer "No sign of manipulation found" (section 3). If you precache with Workbox, or a tool built on it, raise its file size limit: by default Workbox skips files over 2 MB, and the `.wasm` file is 30 MB.

## 3. Photo check

Use the engine's `checkPhoto`. It does the whole check in one call, in this order:
1. The SHA-256 of the file exactly as the user picked it.
2. The preparation for the model (`preparePhoto`).
3. The face search (`FaceFinder`), on the phone. It decides whether the face-swap test applies.
4. The quality, photo and stability tests, on the phone.
5. The face-swap test on the model server, but only when a face was found **and** the user agreed.
6. The agent, which returns a `Report`.

```ts
// file: photo-check.ts
// Photo check with the engine's checkPhoto. Everything runs on the phone, except the face-swap test,
// which runs on our server only when a face is found and the user agreed.
import { FaceFinder, PhotoModel, checkPhoto, isPlainError, translate, type Lang, type Report, type Step } from "@dfd/engine";

let model: Promise<PhotoModel> | null = null;
let finder: Promise<FaceFinder | undefined> | null = null;

/** Loads the model once and reuses it. 24 MB the first time, then from the browser cache. */
export function photoModel(): Promise<PhotoModel> {
  if (!model) {
    model = PhotoModel.load({ modelUrl: "/models/photo_model_int8.onnx", wasmPaths: "/ort/" });
    model.catch(() => (model = null)); // allows another try, for example once the phone is back online
  }
  return model;
}

/**
 * Loads the face finder once and reuses it. If it cannot start (for example its files are missing offline),
 * this gives undefined. checkPhoto then acts as if the photo shows a face, which is the careful choice.
 */
export function faceFinder(): Promise<FaceFinder | undefined> {
  if (!finder) {
    finder = FaceFinder.create({ wasmBase: "/mediapipe", modelUrl: "/live-models/face_landmarker.task" }).catch(() => {
      finder = null; // try again next time
      return undefined;
    });
  }
  return finder;
}

export interface PhotoInput {
  /** The photo exactly as the user picked it. */
  file: File;
  /** The user agreed to send this photo to our server. Ask first. Never default to true. */
  consent: boolean;
  /** The model server address, or "" when there is none. */
  serverUrl: string;
  /** Abort it to stop the check, for example when the user leaves the page. A report still comes back. */
  signal?: AbortSignal;
  /** Called after each step with the likelihood so far. */
  onStep?: (step: Step, likelihood: number) => void;
}

/** Named runPhotoCheck so it does not clash with the engine's own checkPhoto. */
export async function runPhotoCheck({ file, consent, serverUrl, signal, onStep }: PhotoInput): Promise<Report> {
  const [loadedModel, loadedFinder] = await Promise.all([photoModel(), faceFinder()]);
  return checkPhoto({
    file,
    model: loadedModel,
    finder: loadedFinder,
    server: { baseUrl: serverUrl, consent }, // nothing is sent without consent, or when no face is found
    signal,
    onStep,
  });
}

/**
 * Words to show when runPhotoCheck throws, in the user's language. It throws only when the photo cannot be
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

- Start `photoModel()` and `faceFinder()` as soon as the page opens. The model is slow the first time, because it downloads 24 MB. `model.backend` is `"webgpu"` or `"wasm"`. Scores can differ from the Python reference by up to 0.09 on most test photos, and by up to 0.14 on one 24-megapixel photo, because the int8 model behaves a little differently on each runtime.
- Pass the file exactly as the user picked it. Do not resize or compress it first: the preparation must start from the original, and the hash must be of the original.
- `checkPhoto` throws only when the photo cannot be opened: a `PlainError` with "This photo could not be opened in this browser.". That happens when the browser cannot decode the file, or gives back only zeros (an iPhone browser can do that with a very large photo). The photo is read in strips, never on one canvas the size of the whole photo. This has not been tried on an iPhone yet.
- `PhotoModel.load` fails when the model or the `/ort/` files cannot be loaded. When the model file is the problem, the message is "Could not load the photo model (404).", "(text/html).", "(512 B)." or the browser's own network message in the brackets. A failed load stops its worker.
- Neither failure gives a report. Catch both and show `photoErrorWords(error, lang)` from the example.
- `model.close()` stops the worker. Scores still waiting, and every later `score()`, then fail ("The photo model is not loaded."). The example keeps one model for the whole visit, so it never closes it. `finder.close()` frees the face finder in the same way.
- A failed test does not make `checkPhoto` throw ("Stopping, progress and errors" above).
- Order of tests: quality first, then the photo test. Next comes stability, but only when the photo score is above 0.8, and then face swap, but only with a face and consent. The check stops early if the photo is too small or too blurred, or once two tests agree on a fake and the likelihood is 0.90 or more.
- If the stability test cancels the photo sign, the answer is Inconclusive with "The tests found no clear sign either way." If the quality check itself crashes, the reason is "Some tests could not finish, so there is not enough to go on.", not that the photo is too small or blurred.
- `checkPhoto` also takes `id` and `createdAt`, for tests only.

### The face finder

- `FaceFinder.create({ wasmBase, modelUrl })` loads MediaPipe's Face Landmarker. It tries the phone's GPU first and falls back to the CPU; `finder.delegate` says which (`"GPU"` or `"CPU"`). If it cannot start, it throws an error whose message is "The face finder could not start." That sentence has Telugu and Hindi entries, but the example above just goes on without the finder.
- `checkPhoto` calls `finder.find` for you. It also finds small faces in big photos: it shrinks the photo to at most 1280 pixels on its longest side, looks at it whole, and if it sees no face, looks again in overlapping tiles.
- You can call `finder.find(image, signal)` yourself, for example to draw boxes around the faces. `image` is an `ImageBitmap`, a loaded `<img>` or a `<canvas>`. It gives back `{ hasFace, faces }`, with one box (`x`, `y`, `w`, `h`) per face in pixels of the image as given.
- The face search is not a step in the report. You see its result in whether the report has a `face_swap` step.

### When the photo shows a face

`checkPhoto` acts as if there is a face when it cannot tell: no finder was passed, the finder failed, the search was stopped, or the photo could not be decoded for the search. That is the careful choice: it can never give a wrong "No sign of manipulation found".

| Face | `consent` | What happens |
|---|---|---|
| Not found | either | No face-swap test, and nothing is sent. A full answer is possible, offline too |
| Found, or cannot tell | `false` | The face-swap test is listed as skipped. The answer can be "Likely manipulated" or "Inconclusive", never "No sign of manipulation found" (CLAUDE.md section 5) |
| Found, or cannot tell | `true` | The photo goes to the server for the face-swap test, unless the check already stopped (the photo is too small or blurred, or the tests on the phone already confirmed a fake). If the server finds no face, the step says "No face was found in this photo." and the answer cannot be "No sign of manipulation found". With `serverUrl` set to `""`, the step fails with "No server address is set." and the answer is Inconclusive |

If you ever wire the tests yourself instead of using `checkPhoto`, copy `engine/src/checks/photo.ts`. It shows why the face-swap runner must always be added when it applies.

### Offline

- No face found: the full check runs, the same as online.
- A face, no consent: as in the table above.
- A face, with consent: the face-swap step fails with "Could not reach the model server. Check the connection and the server address.", and the answer is "Inconclusive" with the next step "Check your connection and try again." The one exception: if the photo and stability tests already gave "Likely manipulated", the server is never called.
- The face finder's files are not on the phone: `faceFinder()` gives `undefined`, and the check acts as if there is a face.

### The origin label test (23 Dec)

The file's own C2PA label ("Content Credentials"), read on the phone: nothing is uploaded and nothing is fetched at check time. Gemini, for example, signs its videos with one.

- Give `checkPhoto` a `labels` reader, and add `origin: originRunner(file, reader)` to a video's runners. Make the reader once with `c2paLabelReader({ wasmUrl, trustListUrl })` (the two files above). The website does this in `web/src/lib/fileCheck.ts`.
- It runs right after the quality check (`TESTS.origin.early`): before the photo test, and before anything goes to the server.
- A label decides alone (cause `signed_label`, team decision 23 Dec) only when its signature verifies, the file is unchanged since signing, the signer chains to a certificate in `engine/src/checks/c2pa-trust-list.pem` (the official C2PA trust list, snapshot of 23 Dec), and it says AI (`trainedAlgorithmicMedia` or `compositeWithTrainedAlgorithmicMedia`). Then the check stops: a video sends nothing.
- Anything else (no label, a label we cannot read or confirm, a changed file, a camera label) has no probability and changes nothing. Most files carry no label: then the library is not even loaded (the bytes are scanned for a C2PA store first).
- The step's finding says what the label says and, if a check failed, which one. It never says "real".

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

/**
 * The server's upload limit (server/app/thresholds.py). serverRunners and videoRunners already refuse a bigger
 * file before sending it, and the server refuses one before reading it. Checking here only saves hashing the file.
 */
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
- Uploads can be up to 25 MB. A bigger one is refused before the server reads it, and `serverRunners` and `videoRunners` refuse it before sending, with "The file is larger than 25 MB."
- The face test reads only JPEG, PNG, WEBP, GIF, BMP and AVIF photos. Others, such as TIFF and HEIC, get "Could not read this image."
- Stopping a check (the `signal`) also cancels an upload that is still going.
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

### Check what was said (`POST /check/claims`)

The server writes down what was said in a video or voice note, picks out the claims that can be checked against public facts (at most 3), searches the web for each and says whether the sources support or contradict it. Gemini does the listening and the web reading (a team exception to CLAUDE.md rule 8 for this feature only). Fixed rules on the server decide each answer, and every link comes from Google Search's own record of the pages it used, never from the model's text.

**This result is separate from the fake result.** Never merge it into the report's answer or likelihood, as with the caller result: a real person can say something false, and a fake video can say something correct. Show that it was read by AI (`read_by: "ai"`) and always show the sources.

Request: `multipart/form-data` with `file` (a video or audio file) and `consent` (`"true"` only after the user agrees). The engine does not call this endpoint yet; call it with `fetch`.

```ts
const form = new FormData();
form.append("file", file);
form.append("consent", String(consent)); // without "true" the server refuses with 403 and reads nothing
const r = await fetch(`${baseUrl}/check/claims`, { method: "POST", body: form, signal });
if (!r.ok) throw new Error((await r.json()).detail); // plain sentences, listed below
const result: ClaimsResult = await r.json();
```

Response (200):

```ts
type ClaimsResult = {
  source: "real";
  read_by: "ai";
  seconds: number;          // time taken on the server, one decimal
  language: string;         // ISO 639-1 code such as "te", "hi", "en"; "und" when Gemini gave none
  transcript: string;       // what was said, in the original language and script (first 60 seconds only)
  note: null | "no_speech" | "no_claims"; // no_speech: nothing was said (claims is []); no_claims: nothing checkable
  claims: {
    text: string;           // the claim in English
    said: string;           // the words from the transcript that make it
    answer: "supported" | "contradicted" | "cannot_confirm";
    reason: string;         // one or two short sentences
    sources: { site: string; url: string }[]; // at most 5, one per website
  }[];
};
```

The rules (`claim_answer` in `server/app/claims.py`, limits in `server/app/thresholds.py`):
- `contradicted`: Gemini said the sources contradict it **and** they come from at least 2 different websites.
- `supported`: the same, the other way.
- `cannot_confirm` for everything else: the sources were unclear, fewer than 2 websites were found, Gemini's reply could not be read, or the web check for that claim failed. Its `reason` is a fixed sentence.
- A reason that uses "true", "false", "real", "fake", "lying" or "genuine", or holds a link, is replaced by a fixed sentence.

Notes for the page:
- The `url` of a source is Google's link to the page (`vertexaisearch.cloud.google.com/grounding-api-redirect/...`), which opens the real page. `site` is the website's name, such as `thehindu.com`. Show `site` as the link text.
- Only the first 60 seconds of sound are used. It takes about 10 to 30 seconds (one Gemini call to listen, then one web search per claim, run together).
- Nothing is kept or logged: the sound is cut out in the private temp folder and deleted, and the server never logs the transcript, the claims or the file name. The sound is sent to Google's Gemini API.

Errors (`detail`):
- 403 "Media is sent to our server only after you agree. Nothing was checked."
- 413 "The file is larger than 25 MB."
- 400 "This file has no sound to check.", "Could not read the sound in this file." or "This clip is 1.2 s long. Please upload a clip of at least 2 seconds."
- 400 "We could not make out the words clearly enough to check them. Try a clip with clearer speech." The sound is written down twice at the same time; when the two versions differ (`CLAIM_SAME_WORDS`), neither is shown.
- 503 "The check of what was said is not set up on this server." (no `GEMINI_API_KEY` in the environment or in `server/.env`)
- 502 "The check did not finish. Please try again." (Gemini failed or took more than 40 seconds while listening). A failed web search for one claim only makes that claim `cannot_confirm`.

Server set-up: put `GEMINI_API_KEY=...` in `server/.env` (git ignores it) or in the environment. `GEMINI_MODEL` names the model to try first; the server also asks Gemini once for its general Flash models, newest first, and when one is overloaded, over its limit or too slow it tries the next (`GEMINI_MODEL_TRIES`, 4 in all). On a free key each model allows 20 requests a day (one check uses up to 5), and Google Search grounding is refused, so every claim ends as `cannot_confirm` until billing is on.

## 5. Live check

How it fits together:
1. The checker's page opens a call and makes a link (`makeRoomCode`, `joinCall`). The checker sends the link to the other person.
2. The other person opens the link and allows their camera. Their page joins the same call (`joinCall`). Both pages send their own camera and microphone.
3. The video goes straight from one phone to the other over WebRTC. The model server only passes the setup messages between the two phones, and stores nothing.
4. `LiveTracker` watches the other person's video **on the checker's phone**. Never run the tracker on the other person's phone, because they could fake its results.
5. The engine asks for three moves: look at the camera, turn the head, pass a hand across the face. `remoteLiveSession` sends each instruction over the call, and `onInstruction` shows it on the other phone. Apart from the video itself, the check sends only these sentences: no image and no result ever leaves the checker's phone.

`dev/call.ts` is a working version of both pages in one file: open `/call.html` on one device to run the check, then open the link it shows on the other.

### The server address and the network

- The call is set up through the model server's room, at `wss://<server address>/room/<code>`. Give `joinCall` the server's normal address: it makes the `wss://` address itself, and keeps any path.
- On the dev server, the address is `${location.origin}/api`. `dev/vite.config.ts` passes `/api` on to the model server on the laptop, rooms included, so both phones only need to reach the laptop's dev page.
- On the real site, use the `https` address that `bash server/run.sh` prints, the same one as in section 4. Both phones must be able to reach it.
- **Both devices must be on the same Wi-Fi for now.** No STUN or TURN server is set up, and phones on mobile data usually cannot connect without a TURN server. Their call then ends after 30 seconds with "The call could not connect. Try again, or use another network." Once the team chooses a TURN server, it goes in `joinCall`'s `iceServers`. Ask Charan first: a TURN server can be a paid service.
- A room holds two people at most. Anyone with the link can take the second place, so make a new code with `makeRoomCode()` for every call. Its 24 random characters cannot be guessed.

### The checker's page

```ts
// file: live-check.ts
// The checker's side of the live check. The other person's video comes over the call, and the tracker
// watches it on this phone. Only the instruction sentences go back to them.
import {
  LiveTracker,
  joinCall,
  liveRunners,
  makeRoomCode,
  remoteLiveSession,
  runAgent,
  translate,
  type Call,
  type Lang,
  type Report,
  type Step,
} from "@dfd/engine";

export interface CheckerCall {
  call: Call;
  /** Send this link to the person to check. The code is after "#", so it never reaches our web host. */
  link: string;
}

/**
 * Opens a new call and waits in it for the other person.
 * serverUrl: the model server, `${location.origin}/api` on the dev server, the run.sh https address on the site.
 * joinPage: the page the other person opens, for example `${location.origin}/live/join`.
 */
export function startCall(serverUrl: string, joinPage: string, ownCamera: MediaStream): CheckerCall {
  const code = makeRoomCode(); // a new code for every call
  const call = joinCall({ serverUrl, code, localStream: ownCamera });
  void call.ended.then(() => ownCamera.getTracks().forEach((track) => track.stop())); // the call is over: stop this camera
  return { call, link: `${joinPage}#room=${code}` };
}

/** Plays the other person's video once it arrives. If the call ends first, call.ended says why. */
export function showOtherPerson(call: Call, video: HTMLVideoElement): void {
  call.remoteStream.then(
    (stream) => (video.srcObject = stream),
    () => undefined, // call.ended gives the reason
  );
}

export interface LiveCheckOptions {
  call: Call;
  /** The <video> that plays the other person (showOtherPerson). It must be playing. */
  video: HTMLVideoElement;
  /** Shows each instruction on this screen. The other person's page gets it over the call. */
  show: (text: string) => void;
  /** Called after each move with its step and the likelihood so far. */
  onStep?: (step: Step, likelihood: number) => void;
  /** Abort it when the user leaves the page. The check also stops by itself when the call ends. */
  signal?: AbortSignal;
  /** The checker's language, for this screen only. */
  lang?: Lang;
}

/** Start it once call.state is "connected". */
export async function runLiveCheck({ call, video, show, onStep, signal, lang = "en" }: LiveCheckOptions): Promise<Report> {
  const stop = new AbortController();
  const stopCheck = () => stop.abort();
  // The other person left or the call dropped: stop, and still give a report. Passing the call's reason makes it the
  // running move's finding, such as "The other person left the call."
  void call.ended.then((error) => stop.abort(error ?? undefined));
  if (signal?.aborted) stopCheck();
  else signal?.addEventListener("abort", stopCheck, { once: true });

  // Not needed to avoid a crash, but the first move goes better once the video shows something.
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && !stop.signal.aborted) {
    await new Promise((resolve) => {
      video.addEventListener("loadeddata", resolve, { once: true });
      stop.signal.addEventListener("abort", resolve, { once: true });
    });
  }
  const tracker = await LiveTracker.create({
    wasmBase: "/mediapipe", // "/mediapipe/" works too
    faceModelUrl: "/live-models/face_landmarker.task",
    handModelUrl: "/live-models/hand_landmarker.task",
  });
  const session = remoteLiveSession({
    call,
    tracker,
    video,
    show: (text) => show(translate(text, lang)), // this screen only: the other page translates for its own reader
  });
  session.start(); // lets the other page say that a check is running
  try {
    return await runAgent({
      kind: "live",
      consent: false, // nothing goes to the model server: the video goes straight from phone to phone
      hasFace: true,
      sha256: null, // there is no file to hash
      runners: liveRunners(session), // one liveRunners call per check
      signal: stop.signal,
      onStep,
    });
  } finally {
    session.end(); // tells the other page that the check is over
    tracker.close();
  }
}

/** Hangs up. close() ends the call and the received video. This page's own camera is stopped here. */
export function hangUp(call: Call, ownCamera: MediaStream, video: HTMLVideoElement): void {
  call.close();
  ownCamera.getTracks().forEach((track) => track.stop());
  video.pause();
  video.srcObject = null;
}
```

- `remoteLiveSession` gives `liveRunners` what it needs: `observe` watches the received video, and `instruct` shows the sentence on this screen (`show`) and sends it to the other page. It also takes `onFrames`, which gets numbers only, never images. `onFrames` is only for recording our own team's sessions to fit the limits, as the dev pages do. Leave it out of the product.
- `session.start()` and `session.end()` each send one message, at most once. The first instruction sends `start` too, and nothing is sent after `end`.
- The `<video>` must be playing for the tracker to see new frames. The dev page uses `autoplay playsinline muted`. Browsers may refuse to start a video with sound by itself until the user taps the page. A paused video shows no new pictures, so the move fails after 3 seconds (see "Moves and timing").
- `dev/live.ts` runs the same moves on this laptop's own camera, with a `LiveSession` it writes itself (`observe`, `instruct` and the optional `onFrames`). That is for testing only. `observe` may return `null` when there is nothing new to see: that moment is skipped. A session that always returns a frame works as before.

### The other person's page

```ts
// file: live-join.ts
// The page the other person opens from the link. It sends their camera and shows only the five instructions.
// Nothing is tracked on this phone, and no result is shown here.
import { joinCall, onInstruction, translate, type Call, type CallState, type Lang } from "@dfd/engine";

/** The room code after "#room=" in the link. Read it in the browser, inside an effect. */
export function roomFromLink(): string {
  return new URLSearchParams(window.location.hash.slice(1)).get("room") ?? "";
}

export interface JoinPageOptions {
  /** The same model server address as the checker's page. */
  serverUrl: string;
  /** This person's camera and microphone, from getUserMedia. */
  ownCamera: MediaStream;
  /** This person's language. */
  lang: Lang;
  /** Shows one instruction, already in this person's language. */
  showInstruction: (text: string) => void;
  /** A check started (true) or ended (false). Show your own words for these. */
  onCheckRunning: (running: boolean) => void;
  /** The call's state now, then every change. */
  onState: (state: CallState) => void;
  /** The call is over: why, in this person's language, or null when this page hung up. */
  onEnded: (reason: string | null) => void;
}

export function joinAsChecked(o: JoinPageOptions): Call {
  // A missing or broken code ends the call at once with "This call link is not valid. Ask for a new link."
  const call = joinCall({ serverUrl: o.serverUrl, code: roomFromLink(), localStream: o.ownCamera });
  o.onState(call.state);
  call.onState(o.onState);
  const stopListening = onInstruction(call, (message) => {
    if (message.type === "instruct") o.showInstruction(translate(message.text, o.lang));
    else o.onCheckRunning(message.type === "check-started");
  });
  void call.ended.then((error) => {
    stopListening();
    o.ownCamera.getTracks().forEach((track) => track.stop()); // the call is over: stop this phone's camera
    // No "check-ended" can come once the call is over, so take the running check and its instruction off the screen.
    o.onCheckRunning(false);
    o.onEnded(error ? translate(error.message, o.lang) : null);
  });
  return call; // call.close() hangs up; call.remoteStream is the checker's video, if you want to show it
}
```

The other person can only ever see these five sentences (`INSTRUCTIONS` in the engine):
- "Please look straight at the camera."
- "Please turn your head slowly to one side, then back."
- "Please pass your hand slowly across your face."
- "Sorry, we did not see that. Please try once more."
- "Please count from one to ten out loud." (the voice test, only when the checker ticked it)

`onInstruction` drops everything else. Anyone can open a link, and the person running the "check" could be a scammer. If the page showed free text from the other side, a scammer could put a request for an OTP on the other person's screen, under our name. So never show text that came over the call, except what `onInstruction` gives you.

- The sentences travel in English. Each page translates them for its own screen with `translate(text, lang)`, and all five have Telugu and Hindi entries. Never translate before sending: a translated sentence is not one of the five, so the other page would drop it. `remoteLiveSession` already sends the English.
- `check-started` and `check-ended` carry no text. Show your own words for them, in Telugu and Hindi too.

### The call

`joinCall` returns a `Call` at once. It never throws: every problem ends the call with a reason.

| Field | What it is |
|---|---|
| `state` | Where the call is now (next table). `onState(handler)` reports each change, and returns a function that stops listening |
| `remoteStream` | A promise of the other person's video and sound. It rejects with the call's `PlainError` if the call ends before they arrive |
| `ended` | A promise that settles once the call ends, with the reason: a `PlainError`, or `null` when this page hung up. It never rejects |
| `error` | The same reason, or `null` while the call is on |
| `close()` | Hangs up: ends the call, the room and the received video. It does not stop this page's own camera. Safe to call more than once |
| `send`, `onMessage` | Small JSON messages over the call. `remoteLiveSession` and `onInstruction` use them, so you do not need them |

| `state` | Means |
|---|---|
| `opening` | Reaching the room. Up to 10 seconds (`thresholds.CALL.roomOpenTimeoutMs`) |
| `waiting` | In the room, and the other person is not there yet. There is no time limit: call `close()` when the user gives up |
| `connecting` | The two browsers are connecting. Up to 30 seconds (`thresholds.CALL.connectTimeoutMs`) |
| `connected` | The call is on. From here the room is no longer needed: the call goes on even if the room drops |
| `ended` | Over. `ended` and `error` say why |

- Use `call.ended` to learn that the call is over, not `onState`. A broken link ends the call inside `joinCall`, before you can add an `onState` handler.
- `onState` reports changes only, so read `call.state` once at the start too, as `joinAsChecked` does.
- A call cannot start again once it has ended. Make a new one with `joinCall`. On the checker's side, that means a new code and a new link.

Why a call ends. Each one is a `PlainError` (`callWords` in the engine) with Telugu and Hindi entries, so show it with `translate(error.message, lang)`:

| Sentence | When |
|---|---|
| "This call link is not valid. Ask for a new link." | The code is missing or wrong. It must be 4 to 32 letters, digits or `-` |
| "Could not reach the call room. Check the connection and try again." | The room did not open within 10 seconds, the server cannot be reached, or the room dropped before the call was on |
| "This call already has two people. Ask for a new link." | Two people are already in the room |
| "The other person left the call." | The other person hung up or closed the page |
| "The call could not connect. Try again, or use another network." | The two browsers did not connect within 30 seconds, usually because the devices are not on the same network |
| "The call was cut off. Try again." | The connection broke after the call was on |
| "The call has ended." | Only after this page hung up: as `remoteStream`'s rejection, or as a live move's finding. `ended` and `error` give `null` then |

### Moves and timing

- The whole live check has 60 seconds (`thresholds.LIVE_TIME_BUDGET_MS`), 85 when the voice test runs. Photo, voice and video checks have 30 seconds (`thresholds.TIME_BUDGET_MS`).
- Each move waits up to 10 seconds, asks once more ("Sorry, we did not see that. Please try once more."), waits 10 seconds again, then gives up. A move that was not done counts as "did not follow the instructions". That is a warning, not proof.
- The look move always comes first, then the head turn, then the hand. When the checker ticked the voice test, it usually runs right after the look (the agent picks it as the most useful), so the order is look, voice, turn, hand.
- **If the look move sees no face, the check ends there.** The head turn and the hand are not asked for. The report is Inconclusive with "The person did not follow the instructions. That is a warning, not proof.", and the look step's finding is "No face was seen on the call." The same happens when the look move cannot finish: the other two moves are not asked for, and the reason is "Some tests could not finish, so there is not enough to go on."
- If a move is still running when the time is up, its step says "This test took too long and was stopped." The move stops then: nothing calls `observe`, `instruct` or `onFrames` after that.
- `runAgent` returns the report only at the end. To show the likelihood after each move (CLAUDE.md section 4), pass `onStep`, as the example does. The final report is still the answer.
- Call `liveRunners` once per check, and pass its three runners together, as the example does. The head turn is measured from where the head rested during the look move, and those three runners keep that between them. So a camera off to one side does not make the person repeat a real turn, and a head held at an angle does not pass without turning.
- The look move ends once 10 frames show a face (`thresholds.LIVE.lookFrames`) and the head has settled: the last 5 head angles agree to within 8 degrees (`LIVE.restFrames`, `LIVE.restSpreadDegrees`). The head turn is measured from that settled angle, so a person still looking away when the instruction appears is not asked to repeat a real turn.
- The hand counts only when it is over the face in at least 2 frames in a row (`thresholds.LIVE.handCoverFrames`), and in at least 2 frames of that pass the face is hidden or jumps (`LIVE.hiddenFrames`, team decision, 22 Dec). Hidden means the face tracker lost it, or the picture in the face box changed from the face just before the hand by `LIVE.hiddenChange` (0.25) or more. That comparison is made only while the head's pose is within `LIVE.poseDegrees` (5) of the face it is compared with; otherwise the frame's `faceChange` is null (unknown, never hidden), so a head tilt is not a hidden face. A hand found by mistake on a still face, or fingers resting on the cheek, does not count. Frames saved with "Save frames" carry `faceChange` as the tracker measured it, so record the live sessions with this version. The hand move ends only when the face has then been seen clear of the hand for 3 frames in a row (`LIVE.handClearFrames`). A face that vanishes under the hand does not end it. Where the face comes back is compared with where it was before the hand, however long it stayed hidden. If it never comes back, the step says "We did not see a hand pass across the face."
- `remoteLiveSession` reads a picture only once. When the other person's video has shown nothing new since the last look, that moment is skipped. If nothing new comes for 3 seconds (`thresholds.LIVE.stalledMs`), for example because their network stalled or their camera froze, the move fails with "This test could not finish.", and the report says to check the connection. The person is not blamed for a move the video never showed. This uses the video's `getVideoPlaybackQuality()`. In a browser that does not update it, every look is read, as before.
- A call makes its video smaller or larger as the connection changes. The tracker stores the video's size with each frame, so a face that held still is not counted as jumping when the size changes.

### The voice test in the call (23 Dec)

The checker's browser already receives the other person's sound, so the live check can also run the server's voice test. Rules (decided 23 Dec):

- **Only with the checker's tick** (CLAUDE.md rule 7): a tick box on the checker's page, off by default, "Also test their voice on our server. We record about 8 seconds of the call's sound and the server deletes it after the test." With it, pass `consent: true` and a `voice` runner made with `callVoiceRunner({ call, stream: await call.remoteStream, instruct: session.instruct, baseUrl, consent: true })`. Without it, pass `consent: false` and no voice runner: nothing is recorded or sent, and the report has a skipped voice step, "Skipped. This test sends the call to our server, and you did not allow that." The answer is then exactly what it would be without the voice test (the voice test is an extra in a live check, `TestSpec.extraFor`).
- **The other person is told before joining**: the join screen says "The person checking you may also send a few seconds of your voice to our server for a voice test. The server deletes it after the test."
- The voice test runs after the look move (it needs it, like the moves, so with no face the check still ends there). Their screen shows "Please count from one to ten out loud." (one of the five sentences `onInstruction` lets through), and the checker's browser records 8 seconds (`thresholds.LIVE.voiceSeconds`) of their sound with `MediaRecorder` (webm/opus in Chromium), in memory. It is sent once to `POST /check/voice`, then dropped. Nothing about it is logged.
- Its result is always `source: "sample"`: the voice model was fitted on files, never on call sound. Its `ms` is the whole step, recording included.
- In a live check a strong voice sign never decides alone: `ANSWER.enoughAlone` covers voice notes and videos only. A live check still needs a second test to agree. Picture and sound are scored separately and the higher one is the likelihood, but a live check is not held at 50% when its sound was not tested.
- When the voice test runs, the live check gets 25 more seconds (`thresholds.LIVE_VOICE_EXTRA_MS`), so the moves keep their 60.
- If there is no sound track, the sound stops early, the server cannot be reached or the person leaves, the voice step fails with its plain sentence ("No sound came from the other person to test.", the server's sentences, or the call's own reason) and the moves carry on. A voice test that ran and failed blocks "No sign of manipulation found".

### Hanging up

- `runLiveCheck` in the example stops by itself when the call ends, because it aborts the check when `call.ended` settles. Also abort the `signal` you pass when the user leaves the page.
- The move running then stops at once and fails. Its finding is the call's own sentence, such as "The other person left the call.", because `runLiveCheck` passes the reason from `call.ended` to `stop.abort`. `runAgent` keeps the reason as the finding only when it is a `PlainError`. A stop with no reason, such as the page's own `signal`, gives "This test could not finish.". No other move starts, and nothing calls `observe`, `instruct` or `onFrames` again. `runLiveCheck` still returns a report: Inconclusive, unless the evidence had already confirmed a fake. When the other person left (the reason is "The other person left the call."), the reason is "The other person left the call before the check finished. That is a warning, not proof." and the next step "Do not act on anything from this call until you can check with the person another way." (team decision, 22 Dec). Any other stop, "The call was cut off. Try again." included, gives "Some tests could not finish, so there is not enough to go on." and "Check your connection and try again."
- Each phone stops its own camera when the call ends. Both examples do it in `call.ended`, and `hangUp` does it at once. In React, call `hangUp` (or `call.close()` on the other person's page) from the effect's cleanup too, after aborting the check's signal.

### Results

- Every live result has `source: "sample"` until the limits are fitted on our recordings (`thresholds.LIVE.fitted` is `false`). For now, show "Sample" on every live report (rule 1). Never quote any live-check accuracy (CLAUDE.md section 9).
- While the video has no frame yet, the tracker sees no face, and frames before the first face are not counted as glitches. So starting early does not crash or count against the person. Waiting for `loadeddata`, as the example does, is still a good idea.
- If MediaPipe itself fails during a check, that move fails ("This test could not finish."), and so does every later move. The tracker cannot be used again: start a new check, which makes a new `LiveTracker`.
- If `LiveTracker.create` fails (for example the `/mediapipe/` or `/live-models/` files are missing), `runLiveCheck` throws and there is no report. Catch it and tell the user.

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
- "Likely manipulated": a likelihood of 0.90 or more, and a second test agrees. A strong voice sign (0.90 or more) needs no second test; its reason reads "The voice test found strong signs that this voice was made by AI. No second test could confirm it."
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

- No page has run the engine inside Next.js. The photo worker (`new Worker(new URL("./worker.ts", import.meta.url))`), the onnxruntime files and MediaPipe have only run on the Vite dev server (`npm run dev -w @dfd/dev`, pages `/photo.html`, `/live.html`, `/call.html` and `/face.html`). If something fails to load in Next.js, compare with those pages first.
- The project folder uses TypeScript 7, which does not have the older programmable interface. If `next build` fails while it checks types, giving `web` its own TypeScript 5 (in `web`'s `devDependencies`) may fix it. This has not been tried.
- The photo check has not run on a phone yet. Reading photos in strips has not been tried on an iPhone. The face finder and `checkPhoto` have only run on the dev page `/face.html`.
- The check for a newer photo model needs the site to send `ETag` or `Last-Modified`. Nobody has checked what Vercel sends yet.
- The live check has not run with a real person. Stopping on hang-up is covered by the engine's tests only.
- The call has not been tried through the Cloudflare tunnel, or on mobile data. Without a TURN server it needs both devices on the same Wi-Fi (section 5).
- On a phone, the camera needs HTTPS. `next dev --experimental-https` serves your dev site over HTTPS with a self-signed certificate.
