"use client";

import { useEffect, useState } from "react";
import type { CallerInput, CallerResult, Report } from "@deepfake/contract";
import { evaluateCaller, runAgent, type Language } from "@deepfake/engine";
import { evaluateLiveMeasurements, getFaceLandmarker } from "../../lib/live-check";
import { photoWorkerClient } from "../../lib/photo-client";
import { runPhotoCheck } from "../../lib/run-photo-check";

const ASK_OPTIONS: CallerInput["asked"][number][] = [
  "otp",
  "cvv_or_pin",
  "card_number",
  "money",
  "install_app",
  "open_link",
  "stay_on_call",
  "nothing",
];

export default function DevPage() {
  const [online, setOnline] = useState<boolean>(true);
  const [language, setLanguage] = useState<Language>("en");

  // Photo check state
  const [file, setFile] = useState<File | null>(null);
  const [hasFace, setHasFace] = useState(false);
  const [consent, setConsent] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<string>("");
  const [photoReport, setPhotoReport] = useState<Report | null>(null);
  const [modelMissing, setModelMissing] = useState(false);

  // Caller check state
  const [callerNumber, setCallerNumber] = useState("");
  const [claims, setClaims] = useState<CallerInput["claims"]>("bank");
  const [asked, setAsked] = useState<CallerInput["asked"]>([]);
  const [detailsMatch, setDetailsMatch] = useState<CallerInput["detailsMatch"]>("not_sure");
  const [callerResult, setCallerResult] = useState<CallerResult | null>(null);

  // Live sample test state
  const [liveReport, setLiveReport] = useState<Report | null>(null);
  const [landmarkerStatus, setLandmarkerStatus] = useState<string>("");

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  async function handleWarmup() {
    setPhotoStatus("Loading ONNX model in worker...");
    try {
      const res = await photoWorkerClient.warmup();
      setModelMissing(false);
      setPhotoStatus(`Model ready (${res.provider}) in ${res.ms} ms.`);
    } catch (err) {
      const code = (err as Error & { code?: string }).code;
      if (code === "MODEL_NOT_FOUND") {
        setModelMissing(true);
        setPhotoStatus(
          "Model file /models/photo_model_int8.onnx not found. Place it in models/ and re-run copy-assets.",
        );
      } else {
        setPhotoStatus(`Warmup error: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  async function handleRunPhotoCheck() {
    if (!file) return;
    setPhotoStatus("Running photo check...");
    setPhotoReport(null);
    try {
      const outcome = await runPhotoCheck(file, {
        language,
        hasFace,
        consent,
        allowSampleFallback: true,
      });
      setModelMissing(outcome.modelMissing);
      setPhotoReport(outcome.report);
      setPhotoStatus(
        outcome.modelMissing
          ? "Completed with sample fallback (model file missing)."
          : `Completed using ${outcome.provider ?? "browser"}.`,
      );
    } catch (err) {
      setPhotoStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function toggleAsked(item: CallerInput["asked"][number]) {
    setAsked((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  }

  function handleRunCallerCheck() {
    const result = evaluateCaller(
      {
        number: callerNumber || undefined,
        claims,
        asked: asked.length > 0 ? asked : ["nothing"],
        detailsMatch,
      },
      language,
    );
    setCallerResult(result);
  }

  async function handleRunSampleLive() {
    const sampleLiveResults = evaluateLiveMeasurements({
      lookFrames: Array.from({ length: 10 }, () => ({
        faceDetected: true,
        yawDegrees: 0,
        faceBoxAreaRatio: 0.25,
        centerX: 0.5,
        centerY: 0.5,
        photoScore: 0.2,
      })),
      turnFrames: [
        { faceDetected: true, yawDegrees: 35, faceBoxAreaRatio: 0.24, centerX: 0.52, centerY: 0.5, photoScore: 0.21 },
      ],
      handFrames: [
        { faceDetected: false, yawDegrees: 0, faceBoxAreaRatio: 0, centerX: 0, centerY: 0, photoScore: null },
        { faceDetected: false, yawDegrees: 0, faceBoxAreaRatio: 0, centerX: 0, centerY: 0, photoScore: null },
      ],
      turnTimedOut: false,
      handTimedOut: false,
    });

    const report = await runAgent({
      id: crypto.randomUUID(),
      kind: "live",
      sha256: null,
      language,
      availableTests: ["quality", "live_look", "live_turn", "live_hand"],
      runTest: async (test) => {
        if (test === "quality") {
          return {
            id: "quality",
            source: "sample",
            status: "done",
            probability: null,
            sign: "none",
            finding: "Sample: Video frame is clear enough to inspect.",
            ms: 10,
          };
        }
        const match = sampleLiveResults.find((r) => r.id === test);
        if (!match) throw new Error(`Missing live sample for ${test}`);
        return match;
      },
    });
    setLiveReport(report);
  }

  async function handleLoadFaceLandmarker() {
    setLandmarkerStatus("Loading FaceLandmarker...");
    try {
      await getFaceLandmarker();
      setLandmarkerStatus("FaceLandmarker ready (WASM + face_landmarker.task loaded).");
    } catch (err) {
      setLandmarkerStatus(
        `FaceLandmarker error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return (
    <main>
      <h1>Dev Harness (Unstyled — Lane A)</h1>
      <p>
        Network: <strong>{online ? "Online" : "Offline"}</strong>
      </p>

      <label>
        Language:{" "}
        <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
          <option value="en">English</option>
          <option value="te">Telugu</option>
          <option value="hi">Hindi</option>
        </select>
      </label>

      <hr />

      <section>
        <h2>1. Photo Check (Browser / Offline)</h2>
        <div>
          <button type="button" onClick={handleWarmup}>
            Warm up & cache ONNX model
          </button>
        </div>
        <div>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <div>
          <label>
            <input
              type="checkbox"
              checked={hasFace}
              onChange={(e) => setHasFace(e.target.checked)}
            />{" "}
            Photo contains a face
          </label>{" "}
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{" "}
            Server consent granted
          </label>
        </div>
        <button type="button" disabled={!file} onClick={handleRunPhotoCheck}>
          Run photo check
        </button>

        {photoStatus && <p>{photoStatus}</p>}
        {modelMissing && (
          <p>
            <strong>Model missing:</strong> place <code>photo_model_int8.onnx</code> in{" "}
            <code>models/</code> so real browser scores can run.
          </p>
        )}
        {photoReport && (
          <div>
            <h3>
              Result: {photoReport.answer} ({Math.round(photoReport.likelihood * 100)}%)
            </h3>
            <p>{photoReport.reason}</p>
            <p>Next step: {photoReport.nextStep}</p>
            <p>SHA-256: {photoReport.sha256}</p>
            <ul>
              {photoReport.steps.map((s) => (
                <li key={s.test}>
                  <strong>{s.test}</strong>: source={s.result.source}, sign={s.result.sign},
                  probability={s.result.probability ?? "null"}, ms={s.result.ms} —{" "}
                  {s.result.finding}
                </li>
              ))}
            </ul>
            <pre>{JSON.stringify(photoReport, null, 2)}</pre>
          </div>
        )}
      </section>

      <hr />

      <section>
        <h2>2. Caller Check</h2>
        <div>
          <label>
            Caller number (optional, never logged):{" "}
            <input
              type="text"
              value={callerNumber}
              onChange={(e) => setCallerNumber(e.target.value)}
              placeholder="e.g. 1600123456"
            />
          </label>
        </div>
        <div>
          <label>
            Claims to be:{" "}
            <select
              value={claims}
              onChange={(e) => setClaims(e.target.value as CallerInput["claims"])}
            >
              <option value="bank">Bank</option>
              <option value="police_or_government">Police or government</option>
              <option value="family_or_friend">Family or friend</option>
              <option value="company">Company</option>
              <option value="other">Other</option>
            </select>
          </label>
        </div>
        <div>
          <span>Asked for: </span>
          {ASK_OPTIONS.map((item) => (
            <label key={item} style={{ marginRight: 8 }}>
              <input
                type="checkbox"
                checked={asked.includes(item)}
                onChange={() => toggleAsked(item)}
              />{" "}
              {item}
            </label>
          ))}
        </div>
        <div>
          <label>
            Details match your own bank app:{" "}
            <select
              value={detailsMatch}
              onChange={(e) => setDetailsMatch(e.target.value as CallerInput["detailsMatch"])}
            >
              <option value="yes">Yes</option>
              <option value="no">No</option>
              <option value="not_sure">Not sure</option>
            </select>
          </label>
        </div>
        <button type="button" onClick={handleRunCallerCheck}>
          Evaluate caller
        </button>

        {callerResult && <pre>{JSON.stringify(callerResult, null, 2)}</pre>}
      </section>

      <hr />

      <section>
        <h2>3. Live Check (Sample Thresholds)</h2>
        <div>
          <button type="button" onClick={handleLoadFaceLandmarker}>
            Load FaceLandmarker model
          </button>
          {landmarkerStatus && <p>{landmarkerStatus}</p>}
        </div>
        <button type="button" onClick={handleRunSampleLive}>
          Run sample live check session
        </button>
        {liveReport && <pre>{JSON.stringify(liveReport, null, 2)}</pre>}
      </section>
    </main>
  );
}
