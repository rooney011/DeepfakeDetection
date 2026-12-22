// Caller check (CLAUDE.md section 5). Separate from the fake check and never merged with it.
// The answers are likely_scam and cannot_confirm. There is no "genuine".

import type { CallerInput, CallerResult } from "@dfd/contract";
import { CALLER } from "./thresholds";
import { callerWords } from "./words";

const NEVER_ASKED_BY_A_BANK = ["otp", "cvv_or_pin", "card_number", "install_app"] as const;
const WARNINGS = ["money", "open_link", "stay_on_call"] as const;

/**
 * Digits only, without the country code or trunk prefix. The Android pop-up uses the same steps (Prefs.kt):
 * keep digits only; drop a leading "00"; if 12 digits start with "91", drop the "91";
 * if 11 digits start with "0", drop the "0". A number from another country keeps its code.
 */
export function normaliseNumber(number: string): string {
  let digits = number.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

const BANK_NUMBER = new RegExp(`^${CALLER.bankPrefix}\\d{${CALLER.bankDigits - CALLER.bankPrefix.length}}$`);

/** A number in the 1600 series kept for bank and other service calls: it starts with 1600 and has exactly CALLER.bankDigits digits. */
export function isBankNumber(number: string): boolean {
  return BANK_NUMBER.test(normaliseNumber(number));
}

export function checkCaller(input: CallerInput): CallerResult {
  const scamReasons: string[] = [];
  const warnings: string[] = [];

  for (const item of NEVER_ASKED_BY_A_BANK) {
    if (input.asked.includes(item)) scamReasons.push(callerWords.asked[item]);
  }
  if (input.detailsMatch === "no") scamReasons.push(callerWords.detailsDoNotMatch);

  if (input.claims === "bank" && input.number !== undefined && !isBankNumber(input.number)) {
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
