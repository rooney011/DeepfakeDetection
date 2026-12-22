"use client";
// The state behind both "Check a file" screens (website and phone): consent, progress, stop, and what happens when a
// check ends (the report is saved on this device, then the result screen opens). The file itself is never stored.
import { translate, type Lang } from "@dfd/engine";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { fileErrorWords, fileKind, fileServerStatus, runFileCheck, type FileKind, type FilePhase, type FileServerStatus, type ServerPill } from "./fileCheck";
import { TEST_NAMES, formatLikelihood } from "./fileReportView";
import { saveReport } from "./reports";
import { language, serverUrl } from "./settings";

const THING: Record<FileKind, string> = { photo: "photo", voice: "voice note", video: "video" };

const PHASE_WORDS: Record<FilePhase, (kind: FileKind) => string> = {
  loading_model: () => "Loading the photo model. The first time takes a while.",
  checking: (kind) => `Checking the ${THING[kind]}.`,
  sending: (kind) => `Sending the ${THING[kind]} to our server. This takes a few seconds.`,
};

/** Text and colour for the "What we can test today" pills, in the pill styles these screens already use. */
export const SERVER_PILLS: Readonly<Record<ServerPill, { text: string; color: string }>> = {
  ready: { text: "Ready", color: "#0BEBE9" },
  loading: { text: "Loading", color: "#FFC940" },
  off: { text: "Not connected", color: "#FFC940" },
};

export interface FileCheckState {
  /** Exactly what the user ticked. Unticked when the page opens. */
  consent: boolean;
  setConsent: (consent: boolean) => void;
  running: boolean;
  /** The kind of file being checked, while running. */
  kind: FileKind | null;
  /** One plain line: progress while running, or why the last try did not give a report. Null when there is nothing to say. */
  line: string | null;
  /** The voice and video pills, from the server's /health. */
  server: FileServerStatus;
  /** Starts a check of this file, unless one is running. */
  start: (file: File | undefined) => void;
  /** Stops the running check. No other test starts, nothing more is sent, and no report is saved. */
  stop: () => void;
}

/** resultPage: where the finished report opens, for example (id) => `/m/result?id=${id}`. */
export function useFileCheck(resultPage: (id: string) => string): FileCheckState {
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [running, setRunning] = useState(false);
  const [kind, setKind] = useState<FileKind | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [server, setServer] = useState<FileServerStatus>({ voice: "off", video: "off" });
  const current = useRef<AbortController | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let live = true;
    void fileServerStatus(serverUrl()).then((status) => live && setServer(status));
    return () => {
      live = false;
      mounted.current = false;
      current.current?.abort(); // the user left the page: stop the check, send nothing more
    };
  }, []);

  const start = useCallback(
    (file: File | undefined) => {
      if (!file || current.current) return;
      const lang: Lang = language();
      const picked = fileKind(file);
      if (!picked) {
        setLine("This file cannot be checked. Choose a photo, voice note or short video.");
        return;
      }
      const controller = new AbortController();
      current.current = controller;
      setRunning(true);
      setKind(picked);
      setLine(null);
      const say = (text: string) => {
        if (mounted.current && !controller.signal.aborted) setLine(text);
      };
      // Rule 1: a sample result says "Sample" here too, as the report does. Once one step is a sample, the
      // likelihood is marked for the rest of the check.
      let sampleSeen = false;
      const sampleMark = ` (${translate("Sample", lang)})`;
      void runFileCheck({
        file,
        kind: picked,
        consent, // exactly what the user chose
        serverUrl: serverUrl(),
        signal: controller.signal,
        onPhase: (phase) => say(PHASE_WORDS[phase](picked)),
        onStep: (step, likelihood) => {
          const sample = step.result.source === "sample";
          if (sample) sampleSeen = true;
          const finding = translate(step.result.finding, lang) + (sample ? sampleMark : "");
          const chance = formatLikelihood(likelihood) + (sampleSeen ? sampleMark : "");
          say(`${TEST_NAMES[step.test]}: ${finding} Likelihood ${chance}.`);
        },
      })
        .then((report) => {
          if (!mounted.current) return; // left the page: nothing to show, nothing saved
          if (controller.signal.aborted) {
            setLine("Stopped. No report was saved.");
            return;
          }
          try {
            saveReport(report); // the report only: answer, likelihood, steps and fingerprint, never the file
          } catch {
            setLine("The report could not be saved on this device.");
            return;
          }
          router.push(resultPage(report.id));
        })
        .catch((error: unknown) => {
          if (mounted.current) setLine(controller.signal.aborted ? "Stopped. No report was saved." : fileErrorWords(error, lang));
        })
        .finally(() => {
          current.current = null;
          if (mounted.current) {
            setRunning(false);
            setKind(null);
          }
        });
    },
    [consent, resultPage, router],
  );

  const stop = useCallback(() => {
    if (!current.current || current.current.signal.aborted) return;
    current.current.abort();
    setLine("Stopping the check.");
  }, []);

  return { consent, setConsent, running, kind, line, server, start, stop };
}

/** The title over the drop area while a check runs. */
export const checkingTitle = (kind: FileKind): string => `Checking your ${THING[kind]}`;
