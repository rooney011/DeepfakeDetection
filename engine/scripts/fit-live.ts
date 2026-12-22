// Fit the live check limits (LIVE.glitchAtHalf and LIVE.glitchSlope in engine/src/thresholds.ts)
// on our own recorded sessions, and print the lines to paste.
//
// Usage, from the project folder:
//   npx tsx engine/scripts/fit-live.ts [real folder] [swapped folder]
// Defaults: data/live/real and data/live/swapped. Each folder holds the JSON files that
// dev/live.html saves ("Save frame numbers"): { live_look: Frame[], live_turn: Frame[], live_hand: Frame[] }.
// Needs at least 3 real and 3 swapped sessions. Use only our own team, with consent (CLAUDE.md rule 9).
// The files hold frame numbers only, no images. This script only reads them.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Frame } from "../src/live/analyze";
import { type LabelledSession, type LiveFit, type LiveLabel, LIVE_STEPS, WEAK_AUC, fitLiveLimits } from "../src/live/fit";
import { LIVE } from "../src/thresholds";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const [realArg, swappedArg] = process.argv.slice(2);
const folders: Record<LiveLabel, string> = {
  real: realArg ? resolve(realArg) : join(projectRoot, "data/live/real"),
  swapped: swappedArg ? resolve(swappedArg) : join(projectRoot, "data/live/swapped"),
};

const show = (path: string) => {
  const near = relative(process.cwd(), path);
  return near.startsWith("..") ? path : near || ".";
};

function isFrame(value: unknown): value is Frame {
  if (typeof value !== "object" || value === null) return false;
  const f = value as Record<string, unknown>;
  return typeof f.t === "number" && "face" in f && typeof f.handOverFace === "boolean";
}

function readSession(path: string, label: LiveLabel): LabelledSession {
  const data: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error(`${show(path)} is not a saved live session (expected { live_look, live_turn, live_hand }).`);
  }
  const record = data as Record<string, unknown>;
  const frames: LabelledSession["frames"] = {};
  for (const step of LIVE_STEPS) {
    const value = record[step];
    if (value === undefined) continue;
    if (!Array.isArray(value) || !value.every(isFrame)) throw new Error(`${show(path)}: "${step}" is not a list of frames.`);
    frames[step] = value;
  }
  if (Object.keys(frames).length === 0) throw new Error(`${show(path)} has none of ${LIVE_STEPS.join(", ")}.`);
  return { label, frames, name: basename(path) };
}

function readFolder(label: LiveLabel): LabelledSession[] {
  const folder = folders[label];
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`No folder ${show(folder)}. Put the ${label} sessions there, or pass the folder as an argument.`);
  }
  const files = readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".json")).sort();
  return files.map((f) => readSession(join(folder, f), label));
}

const fixed = (v: number | null, digits: number) => (v === null ? "-" : v.toFixed(digits));

function print(fit: LiveFit): void {
  // Rounded so the pasted numbers look like the rest of thresholds.ts.
  const atHalf = Number(fit.glitchAtHalf.toFixed(3));
  const slope = Number(fit.glitchSlope.toFixed(1));
  const usable = fit.glitchSlope > 0;

  console.log(`Fitted on ${fit.n_real} real and ${fit.n_swapped} swapped sessions (${fit.points} finished moves: ${fit.steps.join(", ")}).`);
  console.log("");
  if (usable) {
    console.log("Paste into LIVE in engine/src/thresholds.ts, replacing the two lines there:");
  } else {
    console.log("Do NOT paste these. Swapped sessions did not glitch more than real ones:");
  }
  console.log(`  glitchAtHalf: ${atHalf},`);
  console.log(`  glitchSlope: ${slope},`);
  console.log(`(now: glitchAtHalf ${LIVE.glitchAtHalf}, glitchSlope ${LIVE.glitchSlope})`);
  console.log("");
  console.log(`AUC ${fit.auc.toFixed(3)}  (1 = always tells real and swapped apart, 0.5 = a coin toss)`);
  console.log(fit.auc >= WEAK_AUC && usable ? "Separation: good enough to use." : "Separation: WEAK. The glitch rate does not tell them apart well.");
  console.log("");
  console.log("Each move on its own (rate = glitching frames per frame):");
  for (const step of LIVE_STEPS) {
    const s = fit.perStep[step];
    const pooled = fit.steps.includes(step) ? "" : "  (reported only, not in the fit)";
    console.log(
      `  ${step.padEnd(10)} ${s.n_real} real, ${s.n_swapped} swapped | mean rate ${fixed(s.meanRateReal, 3)} vs ${fixed(s.meanRateSwapped, 3)} | ` +
        `AUC ${fixed(s.auc, 3)} | 50% at ${fixed(s.glitchAtHalf, 3)}, slope ${fixed(s.glitchSlope, 1)}${pooled}`,
    );
  }
  if (fit.warnings.length) {
    console.log("");
    console.log("Warnings:");
    for (const w of fit.warnings) console.log(`  - ${w}`);
  }
  console.log("");
  console.log("Set fitted: true in LIVE only after these numbers also hold on a person who was not recorded here (CLAUDE.md section 10).");
}

try {
  const sessions = [...readFolder("real"), ...readFolder("swapped")];
  console.log(`Read ${sessions.length} sessions from ${show(folders.real)} and ${show(folders.swapped)}.`);
  print(fitLiveLimits(sessions));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
