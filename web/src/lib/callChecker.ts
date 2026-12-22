// The checker's side of the live check ("Check a person"), shared by /check-person and /m/person.
// Follows docs/ENGINE.md section 5: a new room per call, the other person's video arrives over WebRTC, and the face
// and hand tracker watches it on this device only. Nothing goes to the model server except the room's setup
// messages, unless the checker ticks the voice test: then about 8 seconds of the other person's sound are recorded in
// memory, sent once to the server's voice test, and dropped (engine/src/call/voice.ts). The check runs with consent
// only when that box is ticked. No frame, image or sound is kept anywhere; only the finished report (answers,
// likelihoods, step log, no media) is saved with saveReport.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  LiveTracker,
  callVoiceRunner,
  isPlainError,
  joinCall,
  liveRunners,
  liveWords,
  makeRoomCode,
  remoteLiveSession,
  runAgent,
  translate,
  translateReport,
  type Call,
  type CallState,
  type Report,
} from "@dfd/engine";
import { ENGINE_FILES } from "./engineFiles";
import { saveReport } from "./reports";
import { language, serverUrl } from "./settings";

/** "idle" before the first call on this page; otherwise the call's own state. */
export type CallPhase = "idle" | CallState;

/** The two moves Pavan's screens show as Step 1 and Step 2. The look move runs first and has no card. */
export type ShownMove = "live_turn" | "live_hand";

export interface MoveView {
  /** The move's finding in the chosen language, once it has a result. */
  finding: string | null;
  /** The result is a sample, not a fitted test: show "Sample" next to it. */
  sample: boolean;
}

const NO_MOVES: Record<ShownMove, MoveView> = {
  live_turn: { finding: null, sample: false },
  live_hand: { finding: null, sample: false },
};

/** The voice test's card: its finding and its probability, once it has a result. */
export interface VoiceView extends MoveView {
  probability: number | null;
}

const NO_VOICE: VoiceView = { finding: null, sample: false, probability: null };

// Page words for this flow. English only, like the rest of the screens for now: they are not engine sentences,
// so translate() has no Telugu or Hindi for them.
export const callPageWords = {
  cameraRefused: "We could not open your camera and microphone. Allow them and try again.",
  trackerFailed: "Face tracking could not start. Check the connection and try again.",
} as const;

/** Short status for the chip on both screens. Never says anything about the person. */
export function phaseLabel(phase: CallPhase, running: boolean): string {
  if (running) return "Check running";
  switch (phase) {
    case "idle":
      return "No call yet";
    case "opening":
      return "Opening the call";
    case "waiting":
      return "Waiting for the other person";
    case "connecting":
      return "Connecting";
    case "connected":
      return "On the call";
    case "ended":
      return "Call ended";
  }
}

/** The page the other person opens. The code is after "#", so browsers never send it to our web host. */
export function joinLink(code: string): string {
  return `${window.location.origin}/m/person#join=${code}`;
}

function stopTracks(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

function clearMedia(element: HTMLMediaElement | null): void {
  if (!element) return;
  element.pause();
  element.srcObject = null;
}

export function useCheckerCall() {
  /** Plays the other person's video, muted: the tracker reads its frames. */
  const videoRef = useRef<HTMLVideoElement>(null);
  /** Plays the other person's sound. Separate, so a refused autoplay with sound never stops the video. */
  const audioRef = useRef<HTMLAudioElement>(null);
  /** This checker's own camera, muted, in the corner of the video box. The tracker never reads it. */
  const selfVideoRef = useRef<HTMLVideoElement>(null);
  const callRef = useRef<Call | null>(null);
  const cameraRef = useRef<MediaStream | null>(null);
  const checkRef = useRef<AbortController | null>(null);
  /** Counts each Start and each Hang up: a camera that opens after Hang up (or after a newer Start) is turned off. */
  const startRef = useRef(0);
  const mounted = useRef(true);

  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [hasVideo, setHasVideo] = useState(false);
  const [hasSelfVideo, setHasSelfVideo] = useState(false);
  const [running, setRunning] = useState(false);
  const [instruction, setInstruction] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [likelihood, setLikelihood] = useState<number | null>(null);
  const [likelihoodSample, setLikelihoodSample] = useState(false);
  const [moves, setMoves] = useState<Record<ShownMove, MoveView>>(NO_MOVES);
  const [activeMove, setActiveMove] = useState<ShownMove | null>(null);
  /** The checker ticked "Also test their voice on our server". Off by default (CLAUDE.md rule 7). */
  const [voiceConsent, setVoiceConsentState] = useState(false);
  const voiceConsentRef = useRef(false);
  const [voice, setVoice] = useState<VoiceView>(NO_VOICE);
  const [result, setResult] = useState<Report | null>(null);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  // The room code is random, so it is made in the browser only (never during the server render).
  useEffect(() => {
    mounted.current = true;
    setCode(makeRoomCode());
    return () => {
      // Leaving the page: stop the check, hang up, and turn this camera off.
      mounted.current = false;
      startRef.current++;
      checkRef.current?.abort();
      callRef.current?.close();
      callRef.current = null;
      stopTracks(cameraRef.current);
      cameraRef.current = null;
      clearMedia(videoRef.current);
      clearMedia(audioRef.current);
      clearMedia(selfVideoRef.current);
    };
  }, []);

  const link = code ? joinLink(code) : "";

  const startCall = useCallback(async () => {
    if (!code || (callRef.current && callRef.current.state !== "ended")) return;
    setProblem(null);
    setResult(null);
    setLikelihood(null);
    setLikelihoodSample(false);
    setMoves(NO_MOVES);
    setVoice(NO_VOICE);
    const mine = ++startRef.current;
    setPhase("opening");
    let camera: MediaStream;
    try {
      // The offer carries this side's tracks, so the checker needs a camera and microphone too (call/room.ts).
      camera = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      if (mounted.current && startRef.current === mine) {
        setPhase("idle");
        setProblem(callPageWords.cameraRefused);
      }
      return;
    }
    if (!mounted.current || startRef.current !== mine) {
      // Hung up (or started again) while the camera was opening: turn it off at once.
      stopTracks(camera);
      return;
    }
    cameraRef.current = camera;
    const self = selfVideoRef.current;
    if (self) {
      self.srcObject = camera;
      void self.play().catch(() => undefined);
      setHasSelfVideo(true);
    }
    const call = joinCall({ serverUrl: serverUrl(), code, localStream: camera });
    callRef.current = call;
    setPhase(call.state);
    call.onState((state) => {
      if (mounted.current && callRef.current === call) setPhase(state);
    });
    call.remoteStream.then(
      (stream) => {
        if (!mounted.current || callRef.current !== call) return;
        const video = videoRef.current;
        const audio = audioRef.current;
        if (video) {
          video.srcObject = stream;
          void video.play().catch(() => undefined);
        }
        if (audio) {
          audio.srcObject = stream;
          void audio.play().catch(() => undefined); // a browser may refuse sound until a tap: the video still plays
        }
        setHasVideo(true);
      },
      () => undefined, // call.ended says why
    );
    void call.ended.then((error) => {
      stopTracks(camera);
      if (cameraRef.current === camera) cameraRef.current = null;
      if (!mounted.current || callRef.current !== call) return;
      clearMedia(videoRef.current);
      clearMedia(audioRef.current);
      clearMedia(selfVideoRef.current);
      setHasVideo(false);
      setHasSelfVideo(false);
      setPhase("ended");
      setProblem(error ? translate(error.message, language()) : null);
      // A call cannot start again, and anyone with the old link could take the second place: new code, new link.
      setCode(makeRoomCode());
    });
  }, [code]);

  const startCheck = useCallback(async () => {
    const call = callRef.current;
    const video = videoRef.current;
    if (!call || call.state !== "connected" || !video || checkRef.current) return;
    const stop = new AbortController();
    checkRef.current = stop;
    const lang = language();
    // Read once: the box cannot change while the check runs.
    const voiceOn = voiceConsentRef.current;
    setRunning(true);
    setProblem(null);
    setResult(null);
    setLikelihood(null);
    setLikelihoodSample(false);
    setMoves(NO_MOVES);
    setVoice(NO_VOICE);
    setActiveMove(null);
    setInstruction(null);
    // The other person left or the call dropped: stop, still give a report. The call's reason goes with the stop, so
    // "The other person left the call." becomes the move's finding and the report's warning (CLAUDE.md section 5).
    void call.ended.then((error) => stop.abort(error ?? undefined));

    let tracker: LiveTracker | null = null;
    try {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && !stop.signal.aborted) {
        await new Promise((resolve) => {
          video.addEventListener("loadeddata", resolve, { once: true });
          stop.signal.addEventListener("abort", resolve, { once: true });
        });
      }
      // The stream that plays in the video box (it has arrived: Start the check shows only then). Its sound is
      // recorded only for the voice test.
      const remoteSound = await call.remoteStream;
      tracker = await LiveTracker.create({
        wasmBase: ENGINE_FILES.mediapipeBase,
        faceModelUrl: ENGINE_FILES.faceModelUrl,
        handModelUrl: ENGINE_FILES.handModelUrl,
      });
      const session = remoteLiveSession({
        call,
        tracker,
        video,
        // This screen only. The other page gets the English sentence and translates it for its own reader.
        show: (text) => {
          if (!mounted.current) return;
          setInstruction(translate(text, lang));
          // The card of the move being asked for now. The voice test has its own card and may come between the moves.
          if (text === liveWords.turn) setActiveMove("live_turn");
          else if (text === liveWords.hand) setActiveMove("live_hand");
          else if (text === liveWords.count) setActiveMove(null);
        },
      });
      // The voice test only with the checker's tick. Without it no runner is given, nothing is recorded or sent, and
      // the agent records the test as skipped with the consent words.
      const voiceRunner = voiceOn
        ? callVoiceRunner({ call, stream: remoteSound, instruct: session.instruct, baseUrl: serverUrl(), consent: true })
        : undefined;
      session.start();
      let report: Report;
      try {
        report = await runAgent({
          kind: "live",
          // The video goes straight from browser to browser. Only the voice test, when ticked, sends sound to the server.
          consent: voiceOn,
          hasFace: true,
          sha256: null, // no file to hash
          runners: { ...liveRunners(session), ...(voiceRunner ? { voice: voiceRunner } : {}) }, // one liveRunners call per check
          signal: stop.signal,
          onStep: (step, after) => {
            if (!mounted.current) return;
            const sample = step.result.source === "sample";
            setLikelihood(after);
            if (sample) setLikelihoodSample(true);
            if (step.test === "live_hand") setActiveMove(null);
            // Its card shows only when the test ran. A skipped step (box not ticked) stays in the saved report only.
            if (step.test === "voice" && step.result.status !== "skipped") {
              setVoice({ finding: translate(step.result.finding, lang), sample, probability: step.result.probability });
            }
            if (step.test === "live_turn" || step.test === "live_hand") {
              const test = step.test;
              setMoves((prev) => ({ ...prev, [test]: { finding: translate(step.result.finding, lang), sample } }));
            }
          },
        });
      } finally {
        session.end(); // tells the other page that the check is over
      }
      saveReport(report); // answers, likelihoods and findings only: never a frame
      if (mounted.current) setResult(translateReport(report, lang));
    } catch (error) {
      // Only LiveTracker.create gets here: runAgent itself never throws for a failed move.
      if (mounted.current) setProblem(isPlainError(error) ? translate(error.message, lang) : callPageWords.trackerFailed);
    } finally {
      tracker?.close();
      checkRef.current = null;
      if (mounted.current) {
        setRunning(false);
        setActiveMove(null);
        setInstruction(null);
      }
    }
  }, []);

  const stopCheck = useCallback(() => checkRef.current?.abort(), []);

  const setVoiceConsent = useCallback((on: boolean) => {
    if (checkRef.current) return; // fixed while a check runs
    voiceConsentRef.current = on;
    setVoiceConsentState(on);
  }, []);

  const hangUp = useCallback(() => {
    startRef.current++; // a camera still opening is turned off as soon as it opens
    checkRef.current?.abort();
    const call = callRef.current;
    if (call && call.state !== "ended") {
      call.close(); // call.ended then clears the video and makes a new link
    } else {
      setPhase((now) => (now === "opening" ? "idle" : now));
    }
    stopTracks(cameraRef.current);
    cameraRef.current = null;
  }, []);

  const copyLink = useCallback(async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => mounted.current && setCopied(null), 2000);
  }, [link]);

  const shareLink = useCallback(async () => {
    if (!link) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ url: link });
        return;
      } catch {
        // dismissed, or not allowed here: fall back to copying
      }
    }
    await copyLink();
  }, [link, copyLink]);

  return {
    videoRef,
    audioRef,
    selfVideoRef,
    hasSelfVideo,
    link,
    phase,
    /** A call is open or opening: Hang up applies. */
    inCall: phase === "opening" || phase === "waiting" || phase === "connecting" || phase === "connected",
    hasVideo,
    running,
    instruction,
    problem,
    likelihood,
    likelihoodSample,
    moves,
    activeMove,
    voiceConsent,
    setVoiceConsent,
    voice,
    result,
    copied,
    startCall,
    startCheck,
    stopCheck,
    hangUp,
    copyLink,
    shareLink,
  };
}
