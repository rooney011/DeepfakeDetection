// Caller check for /check-caller, /m/caller and /caller (the page the Android pop-up opens).
// The rules are the engine's own (checkCaller, CLAUDE.md section 5). This file only turns Pavan's three yes/no
// questions into the engine's CallerInput. The result is kept in memory only: it is never saved, never sent, and
// never merged with a fake-check result (rules 4 and 6). The caller's number from the pop-up's link is kept in
// memory only, for the 1600 rule. No card number, OTP, CVV, PIN or credit limit is ever asked for (rule 5).
import { useEffect, useMemo, useState } from "react";
import {
  callerNumberFromLink,
  checkCaller,
  translateCaller,
  type CallerInput,
  type CallerResult,
} from "@dfd/engine";
import { language } from "./settings";

export type YesNo = "yes" | "no";

/**
 * Pavan's words for the engine's two caller answers. Charan has not chosen the final words yet
 * (docs/ENGINE.md section 6). Never "genuine", "safe", "verified", "real" or "Spam".
 */
export const CALLER_ANSWER_WORDS: Readonly<Record<CallerResult["answer"], string>> = {
  likely_scam: "Likely a scam",
  cannot_confirm: "Cannot confirm this caller",
};

/** Pavan's colours for the two answers, and for "no result yet". */
export const CALLER_ANSWER_COLOURS: Readonly<Record<CallerResult["answer"] | "none", string>> = {
  likely_scam: "#FFCB3D",
  cannot_confirm: "#f4f4f5",
  none: "#9a9aa3",
};

/** Pavan's three questions, by position: 0 asked for secrets or an app, 1 details match, 2 bank not from 1600. */
export type CallerAnswers = Partial<Record<0 | 1 | 2, YesNo>>;

/** What "yes" to question 0 can mean. The engine gives each its own reason, so the page asks which. */
export const SECRET_ITEMS = [
  { id: "otp", label: "OTP" },
  { id: "cvv_or_pin", label: "CVV or PIN" },
  { id: "card_number", label: "Card number" },
  { id: "install_app", label: "Install an app" },
] as const satisfies readonly { id: CallerInput["asked"][number]; label: string }[];

export type SecretItem = (typeof SECRET_ITEMS)[number]["id"];

/**
 * The engine's input for Pavan's three questions.
 *
 * - Question 0 ("Did they ask for an OTP, CVV, PIN, card number, or to install an app?"): "yes" adds the items the
 *   user picked. Until they pick one, the input is not ready (null), because each item has its own reason.
 * - Question 1 ("Do their details match ... your own bank app?"): yes, no, or not_sure while unanswered.
 * - Question 2 ("Do they say they are a bank, from a number that does not start with 1600?"): "yes" means the caller
 *   claims to be a bank. The engine's 1600 rule needs a number: the pop-up's number when there is one. Without it,
 *   the user has told us the number does not start with 1600, and the engine has no field for that, so an empty
 *   number stands for "a number that is not a 1600 number" (isBankNumber("") is false). Workaround, reported to
 *   the team. "no" maps to "other": either they did not say they are a bank, or they called from a 1600 number,
 *   and in both cases the 1600 rule gives no warning.
 */
export function callerInput(answers: CallerAnswers, picked: readonly SecretItem[], number: string | null): CallerInput | null {
  if (answers[0] === "yes" && picked.length === 0) return null;
  const asked: CallerInput["asked"] = answers[0] === "yes" ? [...picked] : [];
  const claimsBank = answers[2] === "yes";
  return {
    claims: claimsBank ? "bank" : "other",
    asked: asked.length > 0 ? asked : ["nothing"],
    detailsMatch: answers[1] ?? "not_sure",
    ...(claimsBank ? { number: number ?? "" } : {}),
  };
}

/** The engine's 1600 warning, read from the engine itself so the page never keeps its own copy of the rule's words. */
function bankNumberWarning(): string | null {
  const base: CallerInput = { claims: "other", asked: ["nothing"], detailsMatch: "not_sure" };
  const without = checkCaller(base).reasons;
  const extra = checkCaller({ ...base, claims: "bank", number: "" }).reasons.filter((r) => !without.includes(r));
  return extra.length === 1 ? (extra[0] as string) : null;
}

export interface CallerView {
  /** The engine's result in the chosen language, or null until there is something to show. */
  result: CallerResult | null;
  /** The result's reasons without the 1600 warning, which Pavan's screens show in their own warning box. */
  reasons: string[];
  /** The 1600 warning, in the chosen language, when the engine gave it. */
  bankWarning: string | null;
  /** Question 0 was answered yes, but the user has not said what they asked for yet. */
  needsPick: boolean;
}

/**
 * Shows a result as soon as it is "likely_scam", or once all three questions have an answer, as Pavan's screens did.
 * "cannot_confirm" is never shown early: unanswered questions must not look like a finished check.
 */
export function callerView(answers: CallerAnswers, picked: readonly SecretItem[], number: string | null): CallerView {
  const input = callerInput(answers, picked, number);
  if (input === null) return { result: null, reasons: [], bankWarning: null, needsPick: true };
  const english = checkCaller(input);
  const allAnswered = answers[0] !== undefined && answers[1] !== undefined && answers[2] !== undefined;
  if (english.answer !== "likely_scam" && !allAnswered) return { result: null, reasons: [], bankWarning: null, needsPick: false };
  const lang = language();
  const warningEnglish = bankNumberWarning();
  const result = translateCaller(english, lang);
  const at = warningEnglish === null ? -1 : english.reasons.indexOf(warningEnglish);
  return {
    result,
    reasons: result.reasons.filter((_, i) => i !== at),
    bankWarning: at === -1 ? null : (result.reasons[at] as string),
    needsPick: false,
  };
}

/**
 * The caller's number from the Android pop-up's link (<web>/caller#n=<number>), kept in this page's memory only.
 * Never stored, logged or sent: browsers do not send the part after "#" to a server, and nothing here does either.
 * The page reads it once and removes it from the address bar at once, so it is not left on screen (CLAUDE.md
 * section 5, caller rules). The browser keeps its own record of the address the page was opened with.
 * reads counts the links read, so a new call (even from the same number) can start with fresh answers.
 */
export function useCallerNumber(): { number: string | null; reads: number } {
  const [number, setNumber] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    const read = () => {
      // Nothing after "#": keep the number already read. React runs this effect twice in development, and the
      // second run must not forget the number the first run took out of the address.
      if (!window.location.hash) return;
      setNumber(callerNumberFromLink(window.location.hash));
      setReads((n) => n + 1);
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
    };
    read();
    // The pop-up may open the same page again with a new number while it is still open.
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return { number, reads };
}

/** Pavan's state for the caller screens, with the engine's result. */
export function useCallerCheck() {
  const { number, reads } = useCallerNumber();
  const [answers, setAnswers] = useState<CallerAnswers>({});
  const [picked, setPicked] = useState<SecretItem[]>([]);
  // A new caller link: start again with no answers, so the last caller's answers never carry over.
  useEffect(() => {
    setAnswers({});
    setPicked([]);
  }, [reads]);
  const view = useMemo(() => callerView(answers, picked, number), [answers, picked, number]);
  const answer = (question: 0 | 1 | 2, value: YesNo) => {
    setAnswers((prev) => ({ ...prev, [question]: value }));
    if (question === 0 && value === "no") setPicked([]);
  };
  const togglePick = (item: SecretItem) =>
    setPicked((prev) => (prev.includes(item) ? prev.filter((p) => p !== item) : [...prev, item]));
  return { answers, picked, view, answer, togglePick };
}
