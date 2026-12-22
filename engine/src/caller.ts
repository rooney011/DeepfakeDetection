// Caller check (CLAUDE.md section 5). Separate from the fake check and never merged with it.
// The answers are likely_scam and cannot_confirm. There is no "genuine".

import type { CallerInput, CallerResult } from "@dfd/contract";
import { CALLER } from "./thresholds";
import { callerWords } from "./words";

const NEVER_ASKED_BY_A_BANK = ["otp", "cvv_or_pin", "card_number", "install_app"] as const;
const WARNINGS = ["money", "open_link", "stay_on_call"] as const;

/** Digits only, without +91 or a leading 0. */
export function normaliseNumber(number: string): string {
  const digits = number.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

export function checkCaller(input: CallerInput): CallerResult {
  const scamReasons: string[] = [];
  const warnings: string[] = [];

  for (const item of NEVER_ASKED_BY_A_BANK) {
    if (input.asked.includes(item)) scamReasons.push(callerWords.asked[item]);
  }
  if (input.detailsMatch === "no") scamReasons.push(callerWords.detailsDoNotMatch);

  if (input.claims === "bank" && input.number !== undefined && !normaliseNumber(input.number).startsWith(CALLER.bankPrefix)) {
    warnings.push(callerWords.notBankNumber);
  }
  for (const item of WARNINGS) {
    if (input.asked.includes(item)) warnings.push(callerWords.warnings[item]);
  }
  if (input.claims === "police_or_government") warnings.push(callerWords.police);

  if (scamReasons.length > 0) {
    return { answer: "likely_scam", reasons: [...scamReasons, ...warnings], nextStep: callerWords.nextStep };
  }
  // Correct details prove nothing: some scammers already know them.
  const base = input.detailsMatch === "yes" ? callerWords.detailsMatchProveNothing : callerWords.nothingProves;
  return { answer: "cannot_confirm", reasons: [base, ...warnings], nextStep: callerWords.nextStep };
}
