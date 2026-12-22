// Turns the photo model into the agent's quality, photo and stability tests. All results are real, not samples.

import type { TestResult } from "@dfd/contract";
import type { Runner } from "../agent";
import { signFor } from "../evidence";
import { ANSWER, QUALITY, SIGN, STABILITY } from "../thresholds";
import { photoWords } from "../words";
import type { PhotoModel } from "./model";
import type { PreparedPhoto } from "./prepare";

export function photoRunners(photo: PreparedPhoto, model: PhotoModel): { quality: Runner; photo: Runner; stability: Runner } {
  let firstScore: number | null = null;
  const real = (r: Omit<TestResult, "source" | "status">): TestResult => ({ ...r, source: "real", status: "done" });

  return {
    quality: async () => {
      const small = Math.min(photo.width, photo.height) < QUALITY.minShortSide;
      const blurred = photo.sharpness < QUALITY.minSharpness;
      const finding = small ? photoWords.tooSmall : blurred ? photoWords.tooBlurred : photoWords.qualityOk;
      return real({ id: "quality", probability: null, sign: small || blurred ? "not_useful" : "none", finding, ms: 0 });
    },
    photo: async () => {
      const t0 = performance.now();
      const [p] = await model.score([photo.input]);
      firstScore = p as number;
      return real({ id: "photo", probability: firstScore, sign: signFor(firstScore), finding: photoFinding(firstScore), ms: performance.now() - t0 });
    },
    stability: async () => {
      const t0 = performance.now();
      const [p] = await model.score([photo.stabilityInput]);
      const second = p as number;
      const broke = firstScore !== null && firstScore > STABILITY.firstAbove && second < STABILITY.secondBelow;
      return real({
        id: "stability",
        probability: second,
        sign: broke ? "not_useful" : signFor(second),
        finding: broke ? photoWords.stabilityBroke : photoWords.stabilityHeld,
        ms: performance.now() - t0,
      });
    },
  };
}

export function photoFinding(p: number): string {
  if (p >= SIGN.strongAt) return photoWords.strong;
  if (p >= SIGN.weakAt) return photoWords.some;
  if (p <= ANSWER.noSignMax) return photoWords.none;
  return photoWords.unclear;
}
