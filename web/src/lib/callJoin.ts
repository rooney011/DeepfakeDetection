// The side of the person being checked: they open the link (/m/person#join=<code>), allow their camera, and see
// only our five instruction sentences (docs/ENGINE.md section 5, "The other person's page"). Nothing is tracked on
// this device and no result is ever shown here. onInstruction drops any other text, so whoever runs the "check"
// cannot put their own words (such as a request for an OTP) on this screen.
import { useCallback, useEffect, useRef, useState } from "react";
import { ROOM_CODE_PATTERN, callWords, joinCall, onInstruction, translate, type Call } from "@dfd/engine";
import { type CallPhase, callPageWords } from "./callChecker";
import { language, serverUrl } from "./settings";

/**
 * The room code after "#join=" in the link (what callChecker.ts makes, as dev/call.ts does), or after "#room="
 * (the example in docs/ENGINE.md section 5). Null when this is not a join link. Browser only.
 */
export function joinCodeFromLink(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const code = params.get("join") ?? params.get("room");
  return code === null ? null : code.trim();
}

/** Page words for the person being checked. English only for now, like the rest of the screens. */
export const joinWords = {
  ready: "Your camera and microphone go straight to the person who sent this link. We do not record the call.",
  /** Told before joining (CLAUDE.md rule 7): the checker may tick the voice test, which sends a few seconds of sound. */
  voice: "The person checking you may also send a few seconds of your voice to our server for a voice test. The server deletes it after the test.",
  running: "A check is running. Follow the instructions here.",
  over: "The check is over.",
} as const;

export function useJoinedCall(code: string | null) {
  /** This person's own camera, muted, so they can see what they send. Large until the checker's video arrives. */
  const ownVideoRef = useRef<HTMLVideoElement>(null);
  /** The checker's video, muted: their sound plays once, from audioRef. */
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  /** The checker's sound. */
  const audioRef = useRef<HTMLAudioElement>(null);
  const callRef = useRef<Call | null>(null);
  const cameraRef = useRef<MediaStream | null>(null);
  /** Counts each Join and each Leave: a camera that opens after Leave (or after a newer Join) is turned off at once. */
  const startRef = useRef(0);
  const mounted = useRef(true);

  const [phase, setPhase] = useState<CallPhase>("idle");
  const [hasVideo, setHasVideo] = useState(false);
  /** The checker's video is playing: it becomes the main picture and this person's camera the small corner view. */
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [running, setRunning] = useState(false);
  const [checkOver, setCheckOver] = useState(false);
  const [instruction, setInstruction] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      // Leaving the page: hang up and turn the camera off.
      mounted.current = false;
      startRef.current++;
      callRef.current?.close();
      callRef.current = null;
      cameraRef.current?.getTracks().forEach((track) => track.stop());
      cameraRef.current = null;
    };
  }, []);

  const join = useCallback(async () => {
    if (code === null || (callRef.current && callRef.current.state !== "ended")) return;
    const lang = language();
    setProblem(null);
    setCheckOver(false);
    // A missing or broken code ends at once with "This call link is not valid. Ask for a new link.", before the
    // camera is asked for (the room would refuse the code anyway).
    if (!ROOM_CODE_PATTERN.test(code)) {
      setPhase("ended");
      setProblem(translate(callWords.badLink, lang));
      return;
    }
    const mine = ++startRef.current;
    setPhase("opening");
    let camera: MediaStream;
    try {
      camera = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      if (mounted.current && startRef.current === mine) {
        setPhase("idle");
        setProblem(callPageWords.cameraRefused);
      }
      return;
    }
    if (!mounted.current || startRef.current !== mine) {
      // Left (or joined again) while the camera was opening: turn it off at once.
      camera.getTracks().forEach((track) => track.stop());
      return;
    }
    cameraRef.current = camera;
    const own = ownVideoRef.current;
    if (own) {
      own.srcObject = camera;
      void own.play().catch(() => undefined);
    }
    setHasVideo(true);
    const call = joinCall({ serverUrl: serverUrl(), code, localStream: camera });
    callRef.current = call;
    setPhase(call.state);
    call.onState((state) => {
      if (mounted.current && callRef.current === call) setPhase(state);
    });
    const stopListening = onInstruction(call, (message) => {
      if (!mounted.current) return;
      if (message.type === "instruct") {
        setRunning(true);
        setInstruction(translate(message.text, lang));
      } else if (message.type === "check-started") {
        setRunning(true);
        setCheckOver(false);
      } else {
        setRunning(false);
        setCheckOver(true);
        setInstruction(null);
      }
    });
    call.remoteStream.then(
      (stream) => {
        if (!mounted.current || callRef.current !== call) return;
        const audio = audioRef.current;
        if (audio) {
          audio.srcObject = stream;
          void audio.play().catch(() => undefined);
        }
        const remote = remoteVideoRef.current;
        if (remote && stream.getVideoTracks().length > 0) {
          remote.srcObject = stream; // muted element: the sound plays from the audio element only
          void remote.play().catch(() => undefined);
          setHasRemoteVideo(true);
        }
      },
      () => undefined, // call.ended says why
    );
    void call.ended.then((error) => {
      stopListening();
      camera.getTracks().forEach((track) => track.stop()); // the call is over: stop this camera
      if (cameraRef.current === camera) cameraRef.current = null;
      if (!mounted.current || callRef.current !== call) return;
      for (const element of [ownVideoRef.current, remoteVideoRef.current, audioRef.current]) {
        if (!element) continue;
        element.pause();
        element.srcObject = null;
      }
      setHasVideo(false);
      setHasRemoteVideo(false);
      setRunning(false);
      setInstruction(null);
      setPhase("ended");
      setProblem(error ? translate(error.message, lang) : null);
    });
  }, [code]);

  const leave = useCallback(() => {
    startRef.current++; // a camera still opening is turned off as soon as it opens
    const call = callRef.current;
    if (call && call.state !== "ended") {
      call.close(); // call.ended stops the camera and clears the screen
    } else {
      setPhase((now) => (now === "opening" ? "idle" : now));
    }
  }, []);

  return {
    ownVideoRef,
    remoteVideoRef,
    audioRef,
    phase,
    inCall: phase === "opening" || phase === "waiting" || phase === "connecting" || phase === "connected",
    hasVideo,
    hasRemoteVideo,
    running,
    checkOver,
    instruction,
    problem,
    join,
    leave,
  };
}
