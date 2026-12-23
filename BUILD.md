# DeepfakeDetection: backend build plan

This file is for Claude Code. It covers everything except the screens. Pavan designs the screens and builds the whole frontend (`web/`) himself. `CLAUDE.md` explains the whole project. Where the two disagree, `CLAUDE.md` wins.

**Claude Code does no frontend work: no pages, no screens, no styling, nothing in `web/`.** Write the engine as code that Pavan's pages call.

## 1. What we are building

An app that helps a person decide whether to trust a photo, a voice, a video or a caller.

- **Check a file:** photo, voice note or short video.
- **Check a person:** send a link. The app asks the other person to turn their head and pass a hand across their face. A face swap often breaks.
- **Check a caller:** on Android, a pop-up appears when an unknown number calls. Three questions tell the user if it looks like a scam.

An agent picks one test at a time, reads the result, and decides whether to run another or stop.

Event: 20-hour hackathon, PS-CYBER-02. Build order: photo, live check, caller check, voice, then video. If we fall behind, drop video first. Voice moved to next steps at the 9 pm checkpoint on 22 December (no recordings of our own voices), and video waits with it.

## 2. Rules for every session

1. Never invent a result. Until a test is connected, return `"source": "sample"` and show the word "Sample".
2. Never say something is real. The three answers are `likely_manipulated`, `no_sign_found`, `inconclusive`.
3. Never ask for or store a card number, OTP, CVV, PIN or credit limit.
4. Never save uploaded media. Process it in memory or a temp folder, then delete it. Do not log phone numbers.
5. Media goes to the server only after the user agrees (`consent: true`). Refuse the request without it.
6. An AI writing model may only reword finished facts. It never decides an answer.
7. Edit only the folders your lane owns (section 4). If you need a change in `contract/`, ask for it, do not make it.
8. Commit small and often. Do not start a second feature while the first one is broken.

## 3. What is already in this folder

| Path | What it is |
|---|---|
| `models/photo_model_int8.onnx` | Photo model, already tuned by us. 24 MB, for the browser |
| `models/photo_results.json` | What we measured on 22 December |
| `training/embed_photos.py` | Turns photos into saved features. Can be stopped and restarted |
| `training/tune_photo_model.py` | Retrains the last layer, calibrates, tests, writes new model files. Takes seconds |
| `training/check_photo.py` | Reference answers, to check the browser version against |
| `training/photo_common.py` | Exact photo preparation steps |

All four scripts were run and work.

## 4. Folders and who owns them

```
DeepfakeDetection/
  contract/     shared types and sample results      Step 0 only, then frozen
  engine/       agent, rules, report (TypeScript)    Lane A
  web/          Next.js app                          Pavan only. Claude Code does not edit it
  server/       FastAPI: voice, face, video, rooms   Lane B
  android/      call pop-up app (Kotlin)             Lane C
  training/     tuning scripts                       whoever tunes the model
  models/       model files, not in git
```

## 5. Step 0: foundation (one session, before any lane starts)

**Done on 22 December.** Pavan adds `web` to the npm workspaces when he creates it.

1. `git init`. Add `models/`, `node_modules/`, `.venv/`, `.env*`, `.claude/worktrees/`, `*.npz` and media files to `.gitignore`. Add a `.worktreeinclude` that lists `models/photo_model_int8.onnx` and `.env.local`, so every worktree gets them.
2. Create the folders above. npm workspaces for `contract` and `engine`, Vitest for tests. No Next.js: `web/` is Pavan's.
3. Write `contract/` exactly as below, plus one sample file for each answer.
4. Commit to `main`. After that, `contract/` is frozen.

**This drive may be a Windows-formatted (NTFS) drive.** If `npm install`, `gradlew` or git worktrees fail with permission or symlink errors, do not fight it: move the code to `~/DeepfakeDetection`, and keep only the big model and data files here.

### The shared result format

```ts
// contract/src/index.ts
export type Kind = "photo" | "voice" | "video" | "live" | "caller";
export type Answer = "likely_manipulated" | "no_sign_found" | "inconclusive";
export type TestId =
  | "quality" | "photo" | "stability" | "origin"        // on the phone
  | "live_look" | "live_turn" | "live_hand"             // on the phone, live check
  | "face_swap" | "voice";                              // on the server, needs consent

export interface TestResult {
  id: TestId;
  source: "real" | "sample";
  status: "done" | "skipped" | "failed";
  probability: number | null;   // calibrated chance of a fake at 50/50 odds, 0 to 1
  sign: "strong_fake" | "weak_fake" | "none" | "not_useful";
  finding: string;              // one plain sentence for the user
  ms: number;
}
export interface Step {         // one line of the step log
  test: TestId;
  why: string;                  // why the agent picked it
  result: TestResult;
  likelihoodAfter: number;      // 0 to 1
}
export interface Report {
  id: string; kind: Kind; createdAt: string;
  answer: Answer; likelihood: number;
  manipulation: "ai_made_image" | "face_swap" | "ai_voice" | null;
  steps: Step[];
  reason: string;               // why this answer
  nextStep: string;             // one thing to do now
  sha256: string | null;        // of the original file, before any change
  caller?: CallerResult;        // separate from the fake check, never merged
}
export interface CallerInput {
  number?: string;
  claims: "bank" | "police_or_government" | "family_or_friend" | "company" | "other";
  asked: ("otp" | "cvv_or_pin" | "card_number" | "money" | "install_app" | "open_link" | "stay_on_call" | "nothing")[];
  detailsMatch: "yes" | "no" | "not_sure";   // user compares with their own bank app
}
export interface CallerResult {
  answer: "likely_scam" | "cannot_confirm";  // there is no "genuine"
  reasons: string[]; nextStep: string;
}
```

## 6. Lane A: engine and phone tests (TypeScript)

Everything here must run in the browser with no network.

### Photo test
- Run `photo_model_int8.onnx` with `onnxruntime-web`. Try WebGPU, fall back to WASM. Load it once, in a Web Worker, and cache it for offline use.
- Input name: read it from the session. Shape `[1, 3, 384, 384]`, float32. The output is one number `z`. `probability = 1 / (1 + exp(-z))`, already calibrated.
- **Prepare every photo in this order, or the scores are wrong:**
  1. Apply the EXIF rotation, convert to RGB.
  2. Resize so the shortest side is 256, then save and reload as JPEG at quality 0.92.
  3. Resize so the shortest side is 440, then crop the centre 384 x 384.
  4. Divide by 255, subtract mean `[0.48145466, 0.4578275, 0.40821073]`, divide by std `[0.26862954, 0.26130258, 0.27577711]`, order channels first.
- Skipping step 2 nearly doubled the real photos called fake in our test (5% to 9%).
- **Check:** run `python training/check_photo.py models/photo_model_int8.onnx a.jpg b.jpg` on 10 photos. The browser must agree within 0.05 on each.

### Stability test
- Take the photo after step 2 above. Crop 4% off each side, resize to 90%, save as JPEG at quality 0.85, then do steps 3 and 4 and run the model again. `check_photo.py` prints this second score too.
- If the first answer was above 0.8 and the second is below 0.6, the sign does not hold. Report `not_useful`.

### Quality check
- Shortest side, blur (width of the strong edges on the 256-pixel copy, `engine/src/photo/quality.ts`; a smooth scene with few edges is not judged), and JPEG block strength (only adds a sentence, never blocks). Below 200 px on the shortest side, or very blurred, give `not_useful` and ask for the original.

### Origin check
- Read C2PA and EXIF. A valid AI-generated label is a strong sign. **Missing data means nothing** and must not change the likelihood.

### Live check
- `@mediapipe/tasks-vision` Face Landmarker on the video we receive, never on the suspect's own device.
- `live_look`: 10 frames facing the camera. Store the average photo score and the face shape as this person's own baseline.
- `live_turn`: ask for a head turn. Check that the turn passed about 30 degrees, then compare the scores and count frames where the face was lost or jumped.
- `live_hand`: ask for a hand across the face. Compare in the same way. A real face simply gets covered. A swapped face is often drawn over the fingers.
- If the person does not follow the instruction within 10 seconds, ask once more, then return `not_useful`. Refusing is a warning in the report, not proof.
- Keep every threshold in `engine/src/thresholds.ts`. We will fit them on our own recorded sessions. Until then mark the results `sample`.

### Agent
A small policy, not a chatbot. Loop:
1. List the tests that apply to this input, have not run, and are allowed by consent.
2. Score each one: `usefulness = p * (1 - p) * strength / (seconds + 0.5)`, where `p` is the current likelihood and `strength` comes from `thresholds.ts`.
3. Run the best one, add a `Step` with a plain `why`, update the likelihood.
4. Stop when a rule below gives an answer, no test is left, or 30 seconds have passed.

Combine: start at 50%. Add the log-odds of each useful test, multiplied by its weight in `thresholds.ts`. Photo and stability look at the same thing, so stability only confirms or cancels the photo sign. It never adds its own evidence.

### Answers (starting rules)
- `likely_manipulated`: likelihood 0.90 or more, **and** a second test agrees. For a photo, the stability test holding counts as the second test. One exception (team decision, 23 Dec): a strong voice sign (0.90 or more) is enough on its own, because the voice test has no second test (`ANSWER.enoughAlone`); the reason then says no second test confirmed it. Second exception (23 Dec): a verified origin label saying AI-made decides alone for a photo or video (`origin` in `ANSWER.enoughAlone`, cause `signed_label`).
- `no_sign_found`: every test that applies was run, and likelihood is 0.10 or less. If the photo has a face and the server was refused, this answer is not allowed.
- Everything else: `inconclusive`, with the reason and a next step.

In our photo test these limits gave a clear answer on about 2 of 3 original photos, and about 1% of real photos were called fake.

### Caller rules
- Asked for `otp`, `cvv_or_pin`, `card_number` or `install_app`: `likely_scam`.
- `detailsMatch` is `no`: `likely_scam`.
- Claims to be a bank from a number that does not start with 1600: add a warning. Indian banks must make service calls from 1600 numbers.
- Everything else: `cannot_confirm`. Correct details prove nothing, because some scammers already know them.
- Next step is always: "Hang up and call the number printed on your card."

### Report
- SHA-256 of the original file with Web Crypto. Sentences come from fixed templates in English, Telugu and Hindi. Ask a Telugu and a Hindi speaker on the team to check them.

**Lane A is done when** the engine turns a photo into a full `Report` with the network off, and the tests cover every rule above. Pavan's pages call the engine. Lane A builds no page.

## 7. Lane B: model server (Python, FastAPI)

One virtual environment works for both big models: `torch` (CPU), `torchvision`, `transformers==4.56.2`, `huggingface-hub<1.0`, `fastapi`, `uvicorn`, `python-multipart`, `soundfile`, `scipy`, `pyyaml`, `imageio-ffmpeg`, `mediapipe`, `opencv-python-headless`. We ran both models on 4.56.2.

| Endpoint | Input | Returns |
|---|---|---|
| `GET /health` | | which models are loaded |
| `POST /check/voice` | audio file, `consent=true` | `TestResult` |
| `POST /check/face` | image file, `consent=true` | `TestResult` |
| `POST /check/video` | video up to 20 s, `consent=true` | list of `TestResult` |
| `WS /room/{code}` | two people | passes WebRTC messages between them, stores nothing |

Load each model once at startup. Run one heavy job at a time (a queue), so the laptop does not run out of memory. Limit uploads to 25 MB. Mirror the types from `contract/` with Pydantic.

### Voice test
- Code: `https://github.com/thehimanshhu/Group-3-DS-and-AI-Lab-Project`. Weights download by themselves from `TarikaHedaoo/indic-deepfake-voice-detection` (1.26 GB). Clone it into `server/vendor/voice` and keep its licence file.
- The working calls, from inside that folder:
  ```python
  from src.inference import load_settings, load_detector, check_bytes
  settings = load_settings(); model = load_detector(settings)
  check_bytes(model, audio_bytes, settings)   # {"p_fake": ..., "verdict": ..., "seconds": ...}
  ```
- **Its cut-off is 0.00106, not 0.5.** `p_fake` is not a real percentage. Map it with a small logistic fit on `log(p_fake / (1 - p_fake))` using our own recordings, before it goes into `probability`. Until then: below 0.00094 is `none`, 0.00346 or more is `strong_fake`, between them is `weak_fake`.
- Clips must be 2 to 60 seconds. Licence: research use only.
- What we measured on 22 December: 3 of 50 real Telugu and Hindi clips (FLEURS) were called fake. All 50 AI clips (IndicSynth) were caught, but the model was trained on IndicSynth, so that part is an easy test. **Our own voices and AI copies of them are the fair test.**
- Speed on a 2-core server: about 2 seconds for a 4-second clip and 8 to 13 seconds for a 10 to 12-second one. Score only the first 12 seconds in the demo.

### Face-swap test
- Code: `https://github.com/yermandy/GenD`. Weights: `yermandy/GenD_CLIP_L_14` (1.2 GB).
  ```python
  from src.hf.modeling_gend import GenD
  model = GenD.from_pretrained("yermandy/GenD_CLIP_L_14").eval()
  x = torch.stack([model.feature_extractor.preprocess(face) for face in faces])
  p_fake = model(x).softmax(-1)[:, 1]
  ```
- It needs aligned face crops, 256 x 256, with a 1.3 margin. `detector.py` in that repository has `align_face`.
- **It is not ready to trust.** On its own sample faces it caught all 20 fakes, but it also called 8 of 12 real faces fake. Collect our own real and swapped faces, retrain its last layer the same way as `tune_photo_model.py`, and calibrate. Until then return at most `weak_fake`.
- About 0.5 seconds per face on a 2-core server.

### Video
- FFmpeg: 8 frames spread over the clip, plus the sound as 16 kHz mono. Send frames to the face test and sound to the voice test. Report them separately, so a real face with a fake voice is still caught.

### Reaching the server from a phone
- A page on HTTPS cannot call a plain `http://` address, and the camera needs HTTPS. Use a tunnel: `cloudflared tunnel --url http://localhost:8000`, and put its address in `.env.local`.
- Have a second way ready: laptop and phones on the same phone hotspot.

**Lane B is done when** all endpoints work with `curl`, a request without consent is refused, and temp files are gone afterwards.

## 8. Lane C: Android call pop-up (Kotlin)

A very small native app. It does one job, then opens our web app.

- `minSdk 29`. Ask for the role `RoleManager.ROLE_CALL_SCREENING` and the "Display over other apps" permission.
- `CallScreeningService.onScreenCall`: for an incoming call, call `respondToCall` straight away and allow the call. Never block or silence it. Then show the pop-up.
- Android runs this only for numbers outside the user's contacts. **Do not ask for the contacts permission.**
- The pop-up is an overlay window (`TYPE_APPLICATION_OVERLAY`). If the overlay is not allowed, show a high-priority notification instead.
- Words, until the design arrives: "Unknown number. Says they are your bank?" with the buttons "Check caller" and "Close". For a number starting with 1600: "This number range is kept for banks and government. Still never share an OTP."
- We cannot know that a call is spam while it rings, and we cannot hear it. Never write "Spam" on the pop-up.
- "Check caller" opens `<web address>/caller#n=<number>`. The part after `#` stays on the phone and is not sent to the server.
- Test on a real phone with `adb install`, called from a number that is not in its contacts. Check three cases: phone unlocked, phone locked, and app closed.

**Lane C is done when** the pop-up appears within 2 seconds in all three cases.

## 9. Tuning the photo model again

The model here was tuned on 420 photos. More data is the easiest gain.

1. Put photos in `data/real/` and `data/fake/<generator name>/`. Aim for 6,000, about 300 of them from our own phones.
2. `cd training && pip install -r requirements.txt`
3. `python embed_photos.py ../data --out features.npz`. This is the slow part: about 0.3 seconds per version, three versions per photo, on a 2-core server. At that speed 6,000 photos take about 80 minutes, so run it in the background, or use a free Google Colab GPU.
4. `python tune_photo_model.py features.npz --out ../models`. This takes seconds and prints every number we need for the results.

Do not try to train a whole model on this laptop. It has no NVIDIA GPU that we could see.

## 10. Numbers we may quote

| Photos the model had not seen | Open model alone | After our tuning |
|---|---|---|
| Original | 73% | 90% |
| Light compression | 67% | 88% |
| Heavy compression | 53% | 76% |

Average of 40 rounds on 600 public photos (Defactify), 180 unseen in each round. Everyday scenes, not faces. Compression was simulated. The small file in `models/` got 89% on originals, 88% with light compression and 79% with heavy compression, on one unseen set of 180.

Do not quote anything for the live check until it has run on our own sessions.

## 11. Order and check points

| Time | Must be true | If not |
|---|---|---|
| 5:00 pm | Step 0 is on `main` | Nobody starts a lane |
| 6:30 pm | Photo test runs in the phone's browser | Run it on the server, drop the offline claim |
| 7:30 pm | Android pop-up appears on a real call | Use the notification |
| 9:00 pm | Voice test answers on our own voices | Move voice to next steps (**done**, 22 Dec) |
| 10:00 pm | Live check records both people | Prepare a recorded session |
| 12:00 am | Everything works together with the real screens | Drop video |
| 3:00 am | No new features after this | |

## 12. How to start

Running three lanes at once is optional. With one session, do Step 0, then Lane A, Lane C and Lane B in that order.

Open one Claude Code session in this folder and paste:

> Read BUILD.md fully. Do Step 0 only, then stop and show me what you made.

When Step 0 is on `main`, open three terminals in the folder:

```bash
claude --worktree engine     # Lane A
claude --worktree server     # Lane B
claude --worktree android    # Lane C
```

Paste this in each one, with its own lane letter:

> Read BUILD.md. You own Lane A only. Work through it in order, test each part as you finish it, and commit after each one. Do not build styled screens. Stop when "Lane A is done when" is true, and tell me what you tested and what you did not.

Merge one lane at a time into `main`, and run the tests after each merge.
