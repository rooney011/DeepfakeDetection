import type { CallerInput, CallerResult } from "@deepfake/contract";
import type { Language } from "./thresholds";
import { getCallerText } from "./templates";

const SCAM_ASK_FIELDS = new Set<CallerInput["asked"][number]>([
  "otp",
  "cvv_or_pin",
  "card_number",
  "install_app",
]);

export function normalizeDigits(number?: string): string {
  if (!number) return "";
  return number.replace(/\D+/g, "");
}

export function isBank1600Number(number?: string): boolean {
  const digits = normalizeDigits(number);
  return digits.startsWith("1600");
}

/**
 * Evaluates caller verification inputs strictly according to the caller rules.
 * Caller results are always kept separate from media manipulation checks.
 * Never returns "genuine".
 */
export function evaluateCaller(input: CallerInput, lang: Language = "en"): CallerResult {
  const copy = getCallerText(lang);
  const reasons: string[] = [];
  let likelyScam = false;

  for (const item of input.asked) {
    if (SCAM_ASK_FIELDS.has(item)) {
      likelyScam = true;
      reasons.push(copy.askedReasons[item as "otp" | "cvv_or_pin" | "card_number" | "install_app"]);
    }
  }

  if (input.detailsMatch === "no") {
    likelyScam = true;
    reasons.push(copy.detailsMismatch);
  }

  if (input.claims === "bank" && input.number && input.number.trim().length > 0 && !isBank1600Number(input.number)) {
    reasons.push(copy.non1600BankWarning);
  }

  if (!likelyScam) {
    if (input.detailsMatch === "yes") {
      reasons.push(copy.detailsMatchWarning);
    }
    if (reasons.length === 0) {
      reasons.push(copy.cannotConfirmDefault);
    }
  }

  return {
    answer: likelyScam ? "likely_scam" : "cannot_confirm",
    reasons,
    nextStep: copy.nextStep,
  };
}
