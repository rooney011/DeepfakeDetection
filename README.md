# Morpheus: deepfake detection that makes a fake prove itself

Built by team **Heart Pirates** for problem statement **PS-CYBER-02**, "Agentic AI for Deepfake Detection and Authenticity Verification" (20-hour hackathon, 22 to 23 December 2026).

> Other detectors only look at a fake. Ours makes it prove itself.

Morpheus helps a person decide whether to trust a photo, a voice, a video or a caller, at the moment before they act. "Morpheus" is the working name on the screens; the final name is not decided.

## Contents

1. [What it does](#what-it-does)
2. [What works today](#what-works-today)
3. [What we measured](#what-we-measured)
4. [How it works](#how-it-works)
5. [Rules the product never breaks](#rules-the-product-never-breaks)
6. [Run it](#run-it)
7. [Folders](#folders)
8. [Tech stack](#tech-stack)
9. [Models and licences](#models-and-licences)
10. [Privacy](#privacy)
11. [Limits and next steps](#limits-and-next-steps)
12. [Team](#team)

## What it does

| Feature | What the user does | What they get |
|---|---|---|
| **Check a file** | Picks a photo, voice note or short video | One of three answers, a likelihood, the steps the agent took, a next step and the file's SHA-256 fingerprint |
| **Check a person** | Sends a link and starts a call in the browser | The app asks the other person to turn their head and pass a hand across their face. A face swap has to guess what is behind the hand, and it often breaks |
| **Check a caller** | Answers three questions about an unknown caller (on Android a pop-up opens when an unknown number rings) | "Likely a scam" or "Cannot confirm this caller", and always the same next step: hang up and call the number printed on your card |
| **Check what was said** | Picks a video or voice note | The words that were said, the claims in them that can be checked, and whether web sources support or contradict each one, with links |

The only answers to "is this manipulated?" are:

- **Likely manipulated**
- **No sign of manipulation found**
- **Inconclusive**, with a reason and a next step

The app never says a file is real or a caller is genuine. No test can prove that.

## What works today

This is the state on 23 December 2026. Everything was tested in desktop Chromium on a laptop. **Nothing has been tried on a real phone yet.**

| Part | State |
|---|---|
| Photo check | Works in the browser with no upload, and in airplane mode after one online visit |
| Report | Works: answer, likelihood, step log, next step, SHA-256 |
| Caller check | Works on the website and phone screens. The Android pop-up builds on GitHub Actions and has unit tests, but has not been tried on a real call |
| Live check | The call connects between two browsers and the instructions appear on the other screen. It has not been tried with a real person or a real face swap, so its results are marked **Sample** |
| Voice check | Runs on our server. It is fitted on our own voices, but it did not tell two new test clips apart |
| Video check | Runs, but its models only look for a swapped face and an AI voice. A fully AI-made video is caught only when it still carries its maker's signed label |
| Origin label check | Works in the browser with no upload: reads the signed label (C2PA) that tools such as Gemini put in their files, and checks the signature, that the file is unchanged, and that the signer is on the official trust list. Proven on one Gemini video. Most files carry no label, and WhatsApp strips it |
| Face-swap test | Not trustworthy yet. It may give a weak sign at most |
| Check what was said | Writing down the words works on clear speech. The web reading needs a Gemini key with Google Search turned on and has not run for real yet |
| Telugu and Hindi report text | Draft, not yet checked by a native speaker |

## What we measured

Photo model, re-tuned on 23 December 2026 on 5,144 photos and tested on 1,544 it had never seen:

| Photos | Open model alone | After our tuning | Real photos called AI-made |
|---|---|---|---|
| Original | 75% | **95%** | 6% |
| Light compression | 76% | **96%** | 5% |
| Heavy compression | 57% | **86%** | 17% |

- With one image generator left out of training: 93% to 96% right.
- Voice, after fitting on our own recordings: 86% right on 29 unseen team clips (69% of fakes caught, no real clip flagged) and 97% on 96 public clips.
- Face swap on our own faces: it missed most swaps. That is why the product caps it at a weak sign.
- Live check: no results yet, so we quote none.

**Limits to keep in mind:** the photos are everyday scenes, not faces. Compression was simulated. Expect lower numbers on real-world files.

## How it works

```
 file, live call, or caller
            |
      Agent (on the phone)  <---------------+
            | picks one test                | result
            v                               |
   On the phone                    On our server (only with consent)
   quality, photo, stability,      face swap, voice
   live challenges
            |
            v  enough evidence, or no useful test left
      Evidence engine: one calibrated likelihood, then fixed rules
            |
            v
      Answer + report
```

- **The agent** is a small decision program in TypeScript, not a chatbot. It scores each test by how useful it would be right now, runs the best one, reads the result, and repeats until a rule gives an answer or no useful test is left.
- **The evidence engine** starts at 50% and adds the evidence from each test. Picture and sound are scored separately, so a real face cannot hide a fake voice.
- **The stability test** runs the photo model again after a tiny change to the photo. If the answer flips, the first sign is ignored. We test our own detector before we trust it.
- **"Likely manipulated"** needs a likelihood of 0.90 or more and a second test that agrees. Two things count on their own, and the report says so: a strong voice sign (the voice test has no second test), and a verified signed label from the file's maker saying it was made with AI. **"No sign of manipulation found"** needs every test that applies to have run, and a likelihood of 0.10 or less.
- **Caller rules** are fixed: asking for an OTP, CVV, PIN, card number or to install an app means "Likely a scam". Correct details prove nothing, because some scammers already know them.
- **Check what was said** is the one place an AI reads the evidence: Google's Gemini writes down the words and reads the web. Every such result is marked "Read by AI", shows its sources, and is kept apart from the manipulation answer.

## Rules the product never breaks

1. Never invent a result. Anything not from a real model shows the word "Sample".
2. Never say something is real, and never say a caller is genuine.
3. The caller result and the "what was said" result are separate from the manipulation result.
4. Never ask for or store card numbers, OTPs, CVVs, PINs or credit limits.
5. Never keep uploaded media, and never log phone numbers.
6. Media goes to the server only after the user agrees.
7. Never show the word "Spam" on an incoming call. We cannot know that while it rings.

## Run it

You need Node 20 or newer. The model server also needs Python 3.12.

```bash
# from the project folder
npm install
npm test             # tests in every package
npm run typecheck
```

**Website** (the photo check needs no server):

```bash
npm run dev -w @dfd/web        # http://localhost:3000
npm run build -w @dfd/web      # production build; also copies the photo model into the site
```

**Model server** (voice, face swap, video, live call rooms, "what was said"):

```bash
bash server/setup.sh                                             # once: environment, model code, weights
cd server && ~/.venvs/dfd-server/bin/uvicorn app.main:app --port 8000
~/.venvs/dfd-server/bin/python -m pytest -q tests                # its tests
```

For "Check what was said", put `GEMINI_API_KEY=...` in `server/.env`. Git ignores that file.

**Phones:** the camera needs HTTPS. `bash server/run.sh` starts the server with a public HTTPS address.

The model files are not in git. Put `photo_model_int8.onnx` in `models/` before building the website. More commands, including tuning, are in [CLAUDE.md](CLAUDE.md) section 11.

## Folders

```
contract/   shared result format and sample results (frozen)
engine/     agent, evidence engine, caller rules, report text, live check, call
web/        Next.js website and phone screens
server/     FastAPI model server: voice, face swap, video, rooms, "what was said"
android/    call pop-up for Android 10 or newer
training/   scripts that tune and calibrate the models
dev/        plain test pages for development
docs/       ENGINE.md (how pages call the engine) and WEB-CHANGES.md
models/     model files, not in git
```

## Tech stack

| Part | Choice |
|---|---|
| Website and phone screens | Next.js, TypeScript, installable as a PWA |
| Models in the browser | onnxruntime-web (WebGPU first, WASM as fallback) |
| Face and hand tracking | MediaPipe Face Landmarker and Hand Landmarker |
| Live call | WebRTC between two browsers, with a small WebSocket room |
| Agent, engine, rules | Plain TypeScript, tested with Vitest |
| Server | Python, FastAPI, PyTorch on CPU, FFmpeg |
| Android pop-up | Kotlin, CallScreeningService, minSdk 29 |
| Check what was said | Gemini API with Google Search |

## Models and licences

| Test | Model | Licence |
|---|---|---|
| Photo | [Community Forensics ViT-Small](https://huggingface.co/buildborderless/CommunityForensics-DeepfakeDet-ViT), last layer retrained and calibrated by us | MIT |
| Voice | [Indic voice detector F-01](https://huggingface.co/TarikaHedaoo/indic-deepfake-voice-detection) | Research use only |
| Face swap | [GenD, CLIP version](https://huggingface.co/yermandy/GenD_CLIP_L_14) | MIT |

The live challenges build on published research. We did not invent them: [GOTCHA](https://arxiv.org/abs/2210.06186) did. Our contribution is the combination: one agent and one evidence engine for files, live calls and callers, a detector that tests itself, and support for Indian languages on a phone.

## Privacy

- The photo check runs in the browser. The photo never leaves the device.
- Voice notes, videos and face photos go to our server only after the user ticks the consent box. The server processes them in a temp folder and deletes them.
- "Check what was said" also sends the sound to Google's Gemini, and the consent text says so.
- Reports are saved on the device only. There are no accounts.
- The caller check never stores or logs the phone number.
- Face swaps and voice copies used for testing are of our own team only, with consent.

## Limits and next steps

- Try everything on real phones, including airplane mode and the Android pop-up on a real call.
- Record our own live sessions, real and swapped, and fit the live check on them. Until then its results stay marked "Sample".
- Tune the face-swap test on our own cameras and faces.
- Add a test for fully AI-made video.
- Bring real photos called AI-made down from 6% to under 3%.
- Have a native speaker check the Telugu and Hindi text.
- The report is a first assessment, not legal proof.

## Team

**Heart Pirates:** BVS Aneesh, Ch Vishal, G Pavan.
