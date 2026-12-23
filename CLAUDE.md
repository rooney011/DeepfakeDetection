# DeepfakeDetection

Everything a new Claude Code session needs to know about this project. `BUILD.md` holds the detailed engineering steps and the shared data types. If the two disagree, this file wins: fix `BUILD.md`.

## 1. Snapshot

| | |
|---|---|
| Event | 20-hour hackathon, started on the morning of 22 December 2026 (India time) |
| Problem statement | PS-CYBER-02, "Agentic AI for Deepfake Detection and Authenticity Verification" |
| It asks for | Images, video and audio, in real time, with a likelihood and an authenticity report, able to run on edge devices such as phones |
| Team | Heart Pirates: BVS Aneesh, Ch Vishal, G Pavan. Charan leads the build. Vishal is fine-tuning the models. Pavan designs the screens and builds all the frontend |
| Done | Pitch round, first judge review, tuning of the photo model (twice), voice mapping fitted on our own voices |
| Now | Building the product |
| Product name | Not decided. "Nijam" (Telugu for "truth") appears in a design draft as a placeholder only |

### What exists and what does not

| Part | Status |
|---|---|
| Photo model, tuned and calibrated | Ready: `models/photo_model_int8.onnx`, re-tuned by Vishal on 23 Dec on 5,144 photos (section 9). The 22 Dec files are in `models/backup_dec22/`. The website serves its own copy in `web/public/engine-files/`: `npm run build -w @dfd/web` copies it, a bare `npx next build` does not (then run `node web/scripts/copy-engine-files.mjs`) |
| Tuning scripts | Ready and tested: `training/`. Vishal's scripts from PR #2 (23 Dec): `calibrate_voice.py`, `tune_gend.py`, `download_subsets.py`, written for his Windows machine and not run here |
| Shared result format and sample results | Ready: `contract/`, frozen |
| Voice model | Mapping fitted by Vishal on 23 Dec on 186 clips, our own voices and AI copies of them included (`models/voice_calibration.json`, now in `server/app/thresholds.py`, `VOICE_FITTED = True`, so voice results are no longer marked Sample). On 29 team clips kept out of the fit: 86% right, 69% of fakes caught, no real clip called fake. On the two test clips of 23 Dec (`backup/unknown`, one real and one AI) the scores were 0.09 and 0.11: it did not tell them apart. Whether voice comes back into the demo is a team decision (sections 4 and 14 still say next steps) |
| Face-swap model | Still not trustworthy. Vishal tuned a new last layer on 23 Dec (`models/gend_calibrated.pt`): 90% on public faces, but on our own faces it caught 1 in 12 of Pavan's swaps and 13% of Aneesh's (`models/gend_results.json`). The server does not use it: it keeps the open model, capped at a weak sign |
| Agent, evidence engine, caller rules, report in English | Ready and tested: `engine/`. Its limits are starting guesses, not yet fitted on our recordings. Reviewed and fixed on 22 Dec: "No sign" now needs the face-swap test whenever a face is present, a video cannot reach "No sign" from its sound alone, checks can be stopped, and pages get each step as it happens (`onStep`) |
| Photo test in the browser | Works in desktop Chromium: preparation matches Python exactly, scores differ by up to 0.09 (0.14 on one 24 MP photo) because the int8 model behaves differently on each runtime. Big photos are now read in strips so an iPhone can open them, untried on an iPhone. Not yet tried on a phone |
| Face finder and one-call photo check | Built: `engine/src/face/` finds faces in the browser (faces about 160 px or wider in a 4K photo), `checkPhoto()` in `engine/src/checks/` runs the whole photo check. One false face on a moon wallpaper on the GPU. Not tried on a phone |
| Photo quality check | Blur is now judged by edge width, so smooth photos are no longer called "too blurred". Limits measured on 7 wallpapers and 3 public photos with simulated blur, not yet on phone photos |
| Engine to server connection | Built in `engine/src/remote/`: face and voice tests, one request for a video, refuses without consent. Tested with a fake server and once against the local server. `server/run.sh` opens a public HTTPS address for phones; not yet run with a real tunnel |
| Fitting tools | Built: `engine/scripts/fit-live.ts` (live check limits) and `server/scripts/fit_voice.py` (voice mapping). Tested on made-up numbers only: they wait for our recordings |
| Model server | Built and running on the real weights. Voice: 3 of 4 example AI clips caught, 0 of 2 real clips flagged (the model's own training data, so an easy test), 6 to 8 s per clip on this laptop. Face: finds small faces too, about 2 s per photo, capped at a weak sign until tuned. Voice probability uses the mapping fitted on 23 Dec (`VOICE_FITTED = True` in `server/app/thresholds.py`). Reviewed and fixed on 22 Dec: rooms work on the real server, uploads over 25 MB are refused before they are read, only JPEG, PNG, WEBP, GIF, BMP and AVIF photos are opened, leftover uploads are deleted at start, model code and weights pinned |
| Live check analysis | Built in `engine/src/live/`: face and hand tracking, head turn from where the head rests, glitch counting, the hand move waits until the hand has left the face. The hand move counts only when the face is hidden (lost, or its picture changed) or glitches during the pass, so a hand found by mistake on a still face does not count (team decision, 22 Dec; limits measured on one synthetic clip, to fit on our recordings). The picture is compared only while the head's pose is within 5 degrees of the face it is compared with, so a head tilt is not a hidden face (review, 23 Dec). Known cost: a palm held over part of a tilted face may be asked for again; a full sweep counts. Stops after the first move when no face is seen. Runs in Chromium on a still face. Not yet tried with a real person or a real hand. Results marked Sample until fitted on our recordings |
| Origin label check | Built on 23 Dec (`engine/src/checks/origin.ts`, `c2pa-reader.ts`): reads the file's own signed label (C2PA Content Credentials) in the browser, nothing uploaded, works offline. Library `@contentauth/c2pa-web` 0.17.5 (MIT), its 9 MB WASM served from `web/public/engine-files/c2pa/`. A label decides alone only when its signature verifies, the file's hashes match (not changed since signing), the signer is on the official C2PA trust list shipped in `engine/src/checks/c2pa-trust-list.pem` (snapshot of 23 Dec, 38 certificates, never refreshed) and the label says AI-made. Every other case changes nothing and says why. For a video it runs first, so a decided check uploads nothing. Proven in headless Chromium on the one labelled file we have, a Gemini video: "Likely manipulated", zero uploads, also offline; a copy with 4 bytes changed did not decide. Photo labels and camera labels are tested with made-up fixtures only. Not tried on a phone. Most files carry no label (WhatsApp strips it) |
| Voice test in the live call | Built on 23 Dec (`engine/src/live/voice.ts`, `engine/src/call/voice.ts`): when the checker ticks "Also test their voice on our server" (off by default) and the other person was told on the join screen, the other person is asked to count from one to ten, the checker's browser records 8 seconds of their sound in memory and sends it once to `/check/voice`. The step is always marked Sample: the voice model was fitted on files, not on call audio. A strong voice sign never decides a live check alone. Without the tick nothing is recorded and the answer is what it was before (the voice test is an extra in a live check). The live check gets 25 seconds more when the voice test runs. Proven in two headless browsers against the real server with a teammate's recorded voice as the microphone: it scored 0.07 through the call, as the file does. Not tried with a real person speaking, on an iPhone, or with an AI voice |
| Live call between two browsers | Both sides now see both cameras: the other person large, their own small in a corner (23 Dec). First real phone test on 23 Dec: an Android phone and the laptop connected on the same Wi-Fi through `bash dev/phone.sh`. Built in `engine/src/call/`: WebRTC through the server's room, instructions shown on the other person's screen (only our own sentences). Two headless browsers connected over HTTPS through the dev server and the real model server. Not tried on phones. Without a TURN server both devices must be on the same Wi-Fi |
| Telugu and Hindi report text | Draft in `engine/src/i18n/`, every sentence covered. **Not yet checked by a native speaker**, including the three answer labels |
| Website and app screens | Pavan's Next.js screens merged on 22 Dec (PR #1: 9 website and 8 phone screens in `web/`). Wired to the engine and server on 22 Dec (`web/src/lib/`): photo check in the browser with no upload, voice and video through the server only with consent, reports saved on the device, live call and live check through `/api` (WebSocket included), caller check with the engine's rules (the pop-up's number is removed from the address bar at once), settings, and a photo check in airplane mode after one online visit. Tested in headless desktop Chromium on a production build against the real model server. Reviewed and fixed on 23 Dec: Hang up stops a camera that is still opening, broken join links never ask for the camera, Stop works while the model loads, a report link never shows another report, pages open when storage is blocked, "Sample" on the progress line, a fresh caller per link, a re-tuned model reaches airplane mode. The checker's camera is sent to the other person too, and the checker's screen says so (team decision, 23 Dec). "Sent to our server" shows only when a server test finished. Not tried on a phone, over HTTPS, or on Vercel. The pages' own words (progress lines, labels) are English only. Changes Aneesh asked for on 23 Dec about 4 am (all listed in `docs/WEB-CHANGES.md`): a loading window while a file is checked, then "Report generated" before the report opens; Download PDF works on `/reports` and `/m/report` (made in the browser, in English only, `web/src/lib/reportPdf.ts`); a Models page at `/models` with the measured numbers (`web/src/lib/modelFacts.ts`, also read by the dashboard: change the numbers there when a model changes); a Profile page at `/profile` (a name saved on the device, no account); the bell and the search box list the checks saved on the device, never made-up ones; the dashboard's "What is built" and "Limits" tabs are gone; the sidebar name is "Pavan". In Settings the user can make the consent box on the file page start ticked (off by default, can be unticked for each file; team to confirm, rule 7). Tested in headless desktop Chromium only. Share is not connected. Full screen on a phone (23 Dec): the manifest is `display: fullscreen` with PNG icons, and in a normal tab the first tap goes full screen. A phone that opens a website address (for example `/`) is sent to the matching phone screen (`/m/...`) by a small script in `web/src/app/layout.tsx`; "Request desktop site" keeps the website. Installing as an app needs a trusted address: `http://localhost:3300/m` over the USB cable (`bash dev/phone.sh` sets it up), or a public https address; the self-made certificate at the laptop's IP does not install |
| Check what was said | Built on 23 Dec, a judge asked for it: a video or voice note goes to our server (only with consent, and the page says it also goes to Google's Gemini), Gemini writes down the words and picks at most 3 checkable claims, then reads the web with Google Search for each. Answers: `supported` "Sources support this", `contradicted` "Sources contradict this", `cannot_confirm` "Cannot confirm". Supported or contradicted needs Gemini's verdict and at least 2 different websites; links come only from Google's search data, never from the model's text. Server: `POST /check/claims` in `server/app/claims.py`, limits in `server/app/thresholds.py`. Screens: `/check-said` and `/m/said`, in the caller page's look, reached from the website sidebar, a card on the phone home screen, and a link on the file-check pages (menu entries added 23 Dec at Aneesh's request). Needs `GEMINI_API_KEY` in `server/.env` (git-ignored). Nothing is saved. **Real service, 23 Dec 3:30 am, free key:** writing down the words works (two clear voice clips gave the same sentence on both listens; about 15 s). The sound is written down twice, and when the two versions differ nothing is shown ("We could not make out the words"): both test videos fail this, Gemini heard different words on every run. When a model is overloaded the next one is tried. **The web reading has never run for real:** Google Search grounding answers "quota exceeded" on the free key, so it needs billing turned on (a paid service: team decision pending). The free key also allows only 20 requests a day for each model, and one check uses up to 5. None of our test files held a checkable public claim |
| Android call pop-up | Built on GitHub Actions (`.github/workflows/android.yml`): download the APK from the run, then `adb install -r app-debug.apk`. Signed with the team debug key in `android/debug.keystore` (password "android", not a secret), so later builds install over earlier ones; the first install after 22 Dec 10 pm needs `adb uninstall app.callcheck` once. Same 1600 rule as the engine, with unit tests. Not yet tried on a phone |
| Guide for Pavan | `docs/ENGINE.md`: how pages call the engine, files to serve, rules a page must keep. The call, face finder and `checkPhoto()` sections are still to be added |
| Visual design | Drafts only, **nothing approved** (section 12) |

Update this table whenever something changes.

## 2. The idea

> Other detectors only look at a fake. Ours makes it prove itself.

The app helps a person decide whether to trust a photo, a voice, a video or a caller, at the moment before they act.

1. **Check a file:** photo, voice note or short video.
2. **Check a person:** send a link. On the call, the app asks the other person to turn their head and pass a hand across their face. A face swap has to guess what is behind the hand, and it often breaks.
3. **Check a caller:** on Android, a pop-up appears when an unknown number calls. Three questions show whether it looks like a scam. A judge asked for this.

One agent and one evidence engine serve all three. The agent picks one test, reads the result, then decides whether to run another or stop.

### Who it is for
Families, recruiters, fact-checkers and cybercrime teams who must decide whether to trust something right now.

### Why it matters
- On fakes that circulated in 2024, open detectors lost 50% of their AUC on video, 48% on audio and 45% on images ([Deepfake-Eval-2024](https://arxiv.org/abs/2503.02857)).
- A file checker cannot help during a live call.
- "Digital arrest" scams cost India ₹4,057 crore from 2022 to May 2026 (government data reviewed by News18, via NewsBytes). Not all of them used deepfakes. Always say so.

### What is unique
The separate tests build on open research. Never claim that we invented challenges: [GOTCHA](https://arxiv.org/abs/2210.06186) published them, with an AUC of 88.6% for people and 80.1% for automatic scoring. Our contribution is the combination:

- We ask the fake to do something.
- We test our own detector: if a tiny change flips its answer, we do not trust it.
- Each result decides the next test.
- One engine for files, live calls and callers, with Telugu and Hindi support, on a phone.

## 3. Rules that never change

1. **Never invent a result.** Anything not connected to a real model is marked `sample` in the data and shows the word "Sample" on screen.
2. **Never say something is real, and never say a caller is genuine.** No test can prove that.
3. The only answers are:
   - `likely_manipulated`: Likely manipulated
   - `no_sign_found`: No sign of manipulation found
   - `inconclusive`: Inconclusive, with a reason and a next step
4. **The caller result is separate from the fake result.** A real human voice can still be a scammer. Never merge the two. The same holds for the "what was said" result: a fake video can say something correct, and a real person can be wrong.
5. Never ask for or store card numbers, OTPs, CVVs, PINs or credit limits.
6. Never keep uploaded media. Process it in memory or a temp folder, then delete it. Do not log phone numbers.
7. Media goes to the server only after the user agrees. Without consent, refuse the request.
8. An AI writing model may only reword finished facts. It never decides an answer. If it fails, a fixed template writes the same report. **One exception (team decision, 23 Dec):** in "Check what was said" Gemini writes down the words, reads the web and compares. That result is marked "Read by AI", always shows its sources, is decided by fixed rules on top of Gemini's verdict, and is never merged with the fake result.
9. Face swaps and voice copies for testing use only our own team's faces and voices, with consent.
10. Never use the word "Spam" on an incoming call. We cannot know that while it rings.

## 4. Features and order

Finish each row before starting the next.

| Order | Feature | Works when |
|---|---|---|
| 1 | **Photo check:** quality check, photo test, stability test, all in the browser with no upload | A phone in airplane mode gives a full report |
| 2 | **Live check:** link, head turn, hand across the face, likelihood after each step | A real person and a swapped face give clearly different scores |
| 3 | **Caller check:** three questions, rules, Android pop-up | The pop-up appears on a real call from an unknown number |
| 4, moved to next steps | **Voice check:** AI voices in Telugu, Hindi, Tamil and English | Our own voices and AI copies of them are told apart. Moved at the 9 pm checkpoint on 22 Dec because we had no recordings. Comes back when someone records |
| 5 | **Report:** answer, likelihood, step log, next step, SHA-256, PDF | Someone new understands it without help |
| 6 | **Video check:** sampled frames and sound, scored separately | A real face with a fake voice is caught. Needs the voice check, so it waits with it |
| 7 | **Extras:** face-swap test, origin check (C2PA), Telugu and Hindi text, spoken digits challenge | Only if 1 to 6 work |
| Added 23 Dec | **Check what was said:** the words in a video or voice note, checked against web sources. A judge asked for it | A video with a wrong public claim gets "Sources contradict this" with links that open |
| Later | Lip-sync check, known-voice match, kit for video KYC | After the hackathon |

If time runs short, drop video first. WhatsApp forwards are one use among many, not the main story. We cover them by training on compressed copies.

## 5. How it works

```
 file, live call, or caller
            |
      Agent (on the phone)  <---------------+
            | picks one test                | result
            v                               |
   On the phone                    On our server (only with consent)
   quality, photo, stability,      face swap (GenD)
   origin, live challenges         voice (XLS-R)
            |
            v  enough evidence, or no useful test left
      Evidence engine: one calibrated likelihood, then fixed rules
            |
            v
      Answer + report
```

### The agent
A small decision policy in TypeScript, not a chatbot and not LangGraph.

- Usefulness of a test = `p * (1 - p) * strength / (seconds + 0.5)`, where `p` is the current likelihood.
- Run the most useful test that applies and is allowed. Record a step with a plain reason. Repeat.
- Stop when a rule gives an answer, no useful test is left, or 30 seconds have passed (60 for a live check, because each move waits 10 seconds and asks once more; 85 when the voice test runs in the call).

### The evidence engine
- Start at 50%. Add the log-odds of each useful test times its weight.
- The stability test only confirms or cancels the photo sign. It is not separate evidence.
- Picture and sound are scored separately, and the higher one is the likelihood, so a real face cannot hide a fake voice.
- `likely_manipulated`: likelihood 0.90 or more **and** a second test agrees. For a photo, passing the stability test counts as the second. **One exception (team decision, 23 Dec, Aneesh):** a strong voice sign (0.90 or more) is enough on its own in a voice note or a video, because the voice test has no second test. The reason then says "No second test could confirm it." Known cost: nothing guards against a false alarm of the voice test, and we have not measured how many real voices score 0.90 or more. Photos and the live check keep the second-test rule: in a live check a strong voice sign is one piece of evidence and still needs a move to agree. **Second exception (team decision, 23 Dec, Aneesh):** a verified origin label that says AI-made decides alone for a photo or a video (signature valid, file unchanged since signing, signer on the C2PA trust list). The reason then reads "This file carries a signed label from its maker saying it was made with AI." A label that fails any of the three checks changes nothing.
- `no_sign_found`: every test that applies was run, and likelihood is 0.10 or less. Not allowed when a face is present and the face-swap test did not run (refused, failed or missing). A photo longer than 3:1 with no face found counts as having a face (team decision, 22 Dec: the face search is less sure on long screenshots).
- Live check: if the other person leaves before the check ends, the answer is `inconclusive` and the reason treats it as a warning, as with a refusal (section 15). A dropped connection reads as a connection problem instead.
- Everything else is `inconclusive`.
- Keep all limits in one file, `engine/src/thresholds.ts`.

### Caller rules
- Asked for an OTP, CVV, PIN, card number, or to install an app: `likely_scam`.
- Their details do not match the user's own bank app: `likely_scam`.
- Says they are a bank, but the number does not start with 1600: a warning. Commercial banks had to move service calls to 1600 numbers by 1 January 2026 ([TRAI](https://trai.gov.in/sites/default/files/2025-11/PR_No.135of2025.pdf)).
- Everything else: `cannot_confirm`. Correct details prove nothing, because some scammers already know them.
- Asked for money, to open a link or to stay on the call, or says they are police: add a warning. It does not change the answer.
- The Android pop-up passes the number in the link after `#`. The caller page reads it once, removes it from the address bar at once, and never stores or logs it.
- The next step is always to hang up and call the number printed on the card.

### What phones allow
- **Android 10 or newer:** our app can be told about calls from numbers outside the contacts, and can show a small window over the call screen.
- **iPhone:** no pop-up for other apps' calls. The user opens the caller check themselves.
- **Both:** we cannot listen to normal phone calls or WhatsApp calls. The live check works only through our own link.

## 6. Tech stack

| Part | Choice |
|---|---|
| Web app | Next.js, TypeScript, Tailwind, installable as a PWA, on Vercel. Vercel settings: Root Directory `web`, files outside it included, default build and install commands, and one variable, `NEXT_PUBLIC_DFD_SERVER` = the model server's public https address (read at build time, so redeploy when it changes). The model server cannot run on Vercel: `bash server/run.sh` on the laptop gives it a public address |
| Models in the browser | `onnxruntime-web`: WebGPU first, WASM as fallback, in a Web Worker |
| Face tracking | `@mediapipe/tasks-vision` Face Landmarker |
| Live call | WebRTC between two browsers, with a small WebSocket room for setup |
| Agent, engine, rules | Plain TypeScript, tested with Vitest |
| Server | Python, FastAPI, PyTorch on CPU, `transformers==4.56.2`, `huggingface-hub<1.0` |
| Audio and video files | FFmpeg |
| Tuning | scikit-learn on saved model features |
| Android pop-up | Kotlin, `CallScreeningService`, overlay window, `minSdk 29` |
| Report wording | Gemini with a fixed template as fallback. Optional |
| Check what was said | Gemini API (`generateContent`, audio in, Google Search grounding), key in `server/.env`. Check the key's free limits before the demo |
| Demo face swap | Deep-Live-Cam. A demo prop only, never part of the product |

The camera needs HTTPS, and an HTTPS page cannot call a plain `http://` server. For the laptop server use `cloudflared tunnel --url http://localhost:8000`.

## 7. Folders

```
DeepfakeDetection/
  CLAUDE.md     this file
  BUILD.md      engineering steps, shared types, checks
  models/       exists: photo_model_int8.onnx, photo_results.json
  training/     exists: tuning scripts
  contract/     exists: shared types and sample results, frozen
  engine/       exists: agent, evidence engine, rules, report
  web/          exists: Next.js app. Pavan owns the screens and their look
  server/       planned: FastAPI, voice, face, video, rooms
  android/      planned: call pop-up
  data/         planned: real/ and fake/<generator>/, never in git
```

Never commit `models/`, `data/`, `*.npz`, `.env*`, `.venv/`, `node_modules/` or any recording of a person.

One exception (team decision, 23 Dec, Aneesh, for the Vercel deployment): the three files the website serves are in git, in `web/public/engine-files/`: `photo_model_int8.onnx`, `face_landmarker.task` and `hand_landmarker.task`. Vercel builds from GitHub and has no `models/` folder. The folder is still git-ignored, so after a model is re-tuned, build once and commit the new copy with `git add -f web/public/engine-files/photo_model_int8.onnx`. A push of these files needs a patient connection: this repo is set to `http.postBuffer 524288000` and `http.version HTTP/1.1` after a push timed out (error 408).

## 8. Models

### Photo model (ready)
- [Community Forensics ViT-Small](https://huggingface.co/buildborderless/CommunityForensics-DeepfakeDet-ViT), MIT licence. We retrained the last layer and calibrated it.
- Input `[1, 3, 384, 384]`, float32. Output one number `z`. Chance of AI-made = `1 / (1 + exp(-z))`.
- **Prepare every photo in exactly this order:**
  1. Apply EXIF rotation, convert to RGB.
  2. Shortest side to 256, save and reload as JPEG at quality 0.92.
  3. Shortest side to 440, crop the centre 384 x 384.
  4. Divide by 255, subtract `[0.48145466, 0.4578275, 0.40821073]`, divide by `[0.26862954, 0.26130258, 0.27577711]`, channels first.
- Skipping step 2 raised false alarms from 5% to 9%.
- It finds fully AI-made images. It is not a face-swap detector.

### Stability test
Take the photo after step 2, crop 4% off each side, resize to 90%, save as JPEG at 0.85, then do steps 3 and 4 and score again. If the first score was above 0.8 and the second is below 0.6, ignore the sign.

### Voice model (run once)
- [Indic voice detector F-01](https://huggingface.co/TarikaHedaoo/indic-deepfake-voice-detection), 1.26 GB, **research use only**. Code: `github.com/thehimanshhu/Group-3-DS-and-AI-Lab-Project`.
- Its cut-off is **0.00106**, not 0.5. The raw number is not a percentage, so calibrate it on our own recordings.
- Clips must be 2 to 60 seconds. On a 2-core server: about 2 seconds for a 4-second clip, 8 to 13 seconds for a 10 to 12-second one.

### Face-swap model (not trustworthy yet)
- [GenD, CLIP version](https://huggingface.co/yermandy/GenD_CLIP_L_14), 1.2 GB, MIT licence. Code: `github.com/yermandy/GenD`.
- Needs aligned 256 x 256 face crops with a 1.3 margin. Index 1 of the softmax is "fake".
- It caught all 20 sample fakes but also flagged 8 of 12 real faces. Tune it on our own cameras and faces first. Until then it may give a weak sign at most.

## 9. What we measured (22 December 2026)

Photo model, 600 public photos (Defactify), half real and half AI-made. Average of 40 rounds, 180 unseen photos in each:

| Photos | Open model, best cut-off | After our tuning |
|---|---|---|
| Original | 73% | **90%** |
| Light compression | 67% | **88%** |
| Heavy compression | 53% | **76%** |

- When it may skip the 1 in 4 photos it is least sure about: 97% right on originals.
- With one generator left out of training: 86% to 93% on originals.
- The exact file in `models/` on one unseen set of 180: 89%, 88% and 79%.
- Stability test: 93% of correct catches survive a small change, but only 61% of false alarms do.
- Voice model: 3 of 50 real Telugu and Hindi clips flagged. 50 of 50 AI clips caught, but it was trained on that dataset (IndicSynth), so that part is an easy test.

### Measured again on 23 December 2026, after Vishal's re-tuning

Photo model, 5,144 photos, tested on 1,544 unseen ones (one split, `models/photo_results.json`):

| Photos | Open model alone | After tuning | Real photos called AI-made |
|---|---|---|---|
| Original | 75% | **95%** | 6% |
| Light compression | 76% | **96%** | 5% |
| Heavy compression | 57% | **86%** | 17% |

- When it may skip the 1 in 4 photos it is least sure about: 99.6% right on originals.
- With one generator left out of training: 93% to 96% right; 81% to 98% of that generator's images caught.
- In the browser (desktop Chromium, 23 Dec): 5 of 5 unseen photos with known labels right (3 AI-made at 0.998 or more, 2 real at 0.001). Two more test photos, one real and one AI-made, gave 0.999 and 0.04.
- Voice, after fitting: 86% right on 29 unseen team clips (69% of fakes caught, no real clip flagged), 97% on 96 public clips. Two new clips on 23 Dec were not told apart.
- Face swap, tuned last layer: 90% on 349 public faces, but 43% right on Pavan's 21 unseen frames (1 of his 12 swaps caught) and 13% of Aneesh's swaps caught. Not usable.
- One AI-made video (Gemini) and one phone video: both Inconclusive from the models. We have no model for a fully AI-made video: the video check looks for a swapped face and an AI voice only. Since the origin label check (later on 23 Dec) the Gemini video is caught by its own signed label; a copy without the label would still be Inconclusive. The photo model on its frames gave 0.02 to 0.86, none stable.

**Limits to say out loud:** everyday scenes, not faces. Compression was simulated. Expect lower numbers on real-world files. 6% of real photos are called AI-made, above our 3% target. There are no live-check results yet, so never quote any.

### Targets for the final
95% on original photos, 90% on compressed photos, 90% on voice notes, 90% on live calls, under 3% of real media called fake, under 5 seconds per photo. These are targets, not results.

## 10. Data still to collect

| Test | Real | Fake |
|---|---|---|
| Photo, about 6,000 | Public photos plus about 300 from our own phones | Six AI generators |
| Face swap | Our own faces | DeepFakeFace plus swaps of our own team |
| Voice | FLEURS in Telugu, Hindi and English, plus our own recordings | IndicSynth plus AI copies of our own voices |
| Live | Our team doing each move | Our team wearing a swapped face. 72 short sessions in all. Include fingers resting on the cheek without hiding the face, and a face that comes back late after the hand. Save each with "Save frames" on the call page (`?label=real` or `?label=swapped`) |

- Keep every copy of the same picture in the same part: training, calibration or test.
- Leave one generator out of training and test on it.
- For the live check, test on a person who was not used for tuning.
- Judge the voice model on our own recordings.

## 11. Commands that work today

```bash
cd training
pip install -r requirements.txt

# what the model says about a photo, and again after a small change
python check_photo.py ../models/photo_model_int8.onnx photo.jpg

# tune again: needs data/real/ and data/fake/<generator>/
python embed_photos.py ../data --out features.npz        # slow, can be stopped and restarted
python tune_photo_model.py features.npz --out ../models  # seconds, prints every result
```

Tuning overwrites the files in `models/`. Copy the old ones first.

```bash
# from the project folder (needs Node 20 or newer)
npm install
npm test            # tests in every package
npm run typecheck   # TypeScript check in every package
npm run samples -w @dfd/contract   # rewrite contract/samples/*.json after editing contract/src/samples.ts
```

```bash
# plain photo test page, dev only (never part of the product)
npm run dev -w @dfd/dev                # http://localhost:5173/photo.html
HTTPS=1 npm run dev -w @dfd/dev        # https://<laptop IP>:5173/photo.html for a phone on the same Wi-Fi
# live check page: http://localhost:5173/live.html (needs dev/models/face_landmarker.task and hand_landmarker.task)
# live call between two phones on the same Wi-Fi (model server running on port 8000; /api on the dev server is passed to it):
HTTPS=1 npm run dev -w @dfd/dev -- --host   # phone A opens https://<laptop IP>:5173/call.html, phone B opens the #join= link it shows
# face finder page: http://localhost:5173/face.html

# model server setup: environment in ~/.venvs/dfd-server, model code in server/vendor/, weights in the Hugging Face cache
bash server/setup.sh

# run the server and its tests (from server/)
~/.venvs/dfd-server/bin/uvicorn app.main:app --port 8000
~/.venvs/dfd-server/bin/python -m pytest -q tests

# server plus a public HTTPS address for phones (Ctrl+C stops both; anyone with the address can reach it)
bash server/run.sh

# fit the limits on our own recordings, then paste the printed lines into the thresholds files
npx tsx engine/scripts/fit-live.ts data/live/real data/live/swapped        # live check
cd server && ~/.venvs/dfd-server/bin/python scripts/fit_voice.py ../data/voice/real ../data/voice/fake   # voice
```

Packages export their TypeScript source directly, so the web app needs `transpilePackages: ["@dfd/contract", "@dfd/engine"]` in `next.config`.

```bash
# web app (from the project folder). predev/prebuild copy the engine files into web/public/engine-files first.
# Airplane mode needs the service worker, which runs only in a production build (next start), on localhost or HTTPS:
#   cd web && NEXT_DIST_DIR=.next-test npx next build && NEXT_DIST_DIR=.next-test npx next start -p 3200
# Demo (team decision, 23 Dec): build with NEXT_PUBLIC_DFD_SERVER set to the one tunnel address, and do not change
# the server in Settings on only one phone: the join link carries only the room code, so both phones must use the same server.
# A build with its own NEXT_DIST_DIR rewrites web/tsconfig.json and web/next-env.d.ts: put them back before committing.
# Phone test on the same Wi-Fi, one command (model server + website + an HTTPS front; nothing leaves the network).
# It prints the address to open, by the laptop's IP (https://192.168.x.x:3443/check-person). The laptop's network
# name (pop-os.local) does NOT work on the phone: Chrome on Android gave a DNS error (23 Dec). With the phone on a
# USB cable the script also offers https://localhost:3443, which never changes. Self-made certificate: each browser
# warns once. Tried with an Android phone on 23 Dec: the call connected. Not tried on an iPhone.
bash dev/phone.sh                          # add --build after code or model changes
# With an Android phone on a USB cable (USB debugging on), the phone screens open on it when this starts, and the
# call link opens on it when the laptop presses "Start the call". Tested with a stand-in for adb only, not a phone.
npm run dev -w @dfd/web                    # http://localhost:3000, /api is passed to the model server on port 8000
npm run dev -w @dfd/web -- --experimental-https -H 0.0.0.0   # https for phones on the same Wi-Fi
npm run build -w @dfd/web
```

Add the commands for the web app, server and Android app here as soon as they exist.

## 12. Design status

**Nothing is approved. Do not design or style anything until Charan says so.**

**Claude Code does no design work: no new screens, no styling, no visual changes.** Pavan turns the designs into the web app and the app screens. Since 22 Dec, at the team's request, Claude Code wires Pavan's screens to the engine and server (logic only, his look kept exactly, every visible change listed for him). `web/src/lib/` holds that wiring. On 23 Dec Aneesh asked for new pieces directly (the "what was said" pages, the Models and Profile pages, the loading window, the bell and search drawers): each reuses Pavan's existing cards and styles, and each is listed for him in `docs/WEB-CHANGES.md`. Anything beyond such a direct request is still Pavan's.

- Rejected: three phone app directions (poster, camera, everyday).
- Website first, app screens later.
- References he chose: near-black background, glowing orange light, glass-like cards, thin tracking boxes around a face, wide modern sans-serif type.
- Palette in those references: `#FE680C`, `#FFC940`, `#0BEBE9`, `#070707`, `#FFFFFF`. Typeface: Agrandir. Check its licence before using it.
- He dislikes anything that looks basic, templated or AI-generated.

## 13. Machines

| Machine | Use it for |
|---|---|
| Pop!_OS laptop: Intel HD 620, 4 threads, about 16 GB memory | Coding, tuning the last layer. No full model training |
| M2 MacBook Air | Demo face swap (not tested yet) |
| Android phone, version 10 or newer | Caller pop-up and the main demo |
| iPhone 17 Pro Max | Browser test |
| Google Colab, free GPU | Preparing thousands of photos |

This folder looks like it is on a Windows-formatted (NTFS) drive. If `npm install`, `gradlew` or git worktrees fail with permission or symlink errors, move the code to `~/DeepfakeDetection` and keep only models and data here.

## 14. The 90-second demo

1. **0 to 10 s:** put the phone in airplane mode.
2. **10 to 30 s, photo:** scan a real photo we have already tested, then an AI-made one. Do not open with a judge's own photo.
3. **30 to 35 s:** go back online. Voice is in next steps (moved at the 9 pm checkpoint): say so in one sentence, do not demo it.
4. **35 to 80 s, live:** a teammate joins the link wearing another teammate's face. Head turn, then hand across the face. The swap breaks on the big screen.
5. **80 to 90 s:** the report opens. If there is time, show the caller pop-up.

Keep a recorded live session as a backup, and say that it is recorded.

### Riskiest parts, test these first
1. Does the photo model run in the phone's browser?
2. Does the face swap run live on the MacBook at 10 frames a second or better?
3. Can the live check tell our real and swapped sessions apart?

## 15. What judges ask

- **"What have you built so far?"** Say exactly what works today, using the table in section 1.
- **"Is a spam call related to deepfakes?"** Not to deepfake detection, but checking whether a caller is who they claim to be is authenticity verification. A real person can also be a fake caller.
- **"A correct credit limit means it is my bank?"** No. Some scammers know the correct limit.
- **"Is the agent ChatGPT?"** No. It is a small decision program. AI only words the report. The one place an AI reads evidence is "Check what was said", and it says so on screen and shows its sources.
- **"Can it tell if someone is lying?"** No. It checks whether public sources support what was said. A person can be wrong without lying, and private matters cannot be checked.
- **"A scammer will not open your link."** Then the refusal is a warning. Live mode is for calls where you set the rules.
- **"Next year's swaps will pass."** Some will. Challenges can be replaced, other tests still count, and Inconclusive is a valid answer.
- **"Is the report legal proof?"** No. It is a first assessment. The hash shows whether the file changed.

## 16. How to work here

- Simple, short words in everything a user reads. No jargon on screen.
- Build the smallest version that really works, test it on a real phone, then improve it.
- Tests must cover every answer rule and every caller rule.
- Commit after each working step. Do not start a new feature while the last one is broken.
- After each task, say what you tested and what you did not.
- Ask before you add a paid service, change an answer rule, or publish anything.
- When a decision changes, update this file in the same commit.
