// Reads the caller's number from the link the Android pop-up opens (android/app/src/main/java/app/callcheck/CallPopup.kt):
//
//   <web address>/caller#n=<number>
//
// The app puts the number through Uri.encode, so "+919876543210" arrives as "n=%2B919876543210". It is empty
// ("n=") when the caller hides their number. The part after "#" never leaves the phone: browsers do not send it.
// This file only reads the number. Whether the page keeps it anywhere, the browser history included, is the
// team's decision (C10), not this file's.

import { CALLER } from "./thresholds";

/**
 * An optional "+", then digits with spaces, dots, dashes or brackets between them. Nothing else: no letters, no
 * "*" or "#" (service codes), no "," or ";" (dialling pauses), and no "+" after the start.
 */
const NUMBER = /^\+?\(?\d(?:[\d ().-]*[\d)])?$/;

/**
 * The phone number in the pop-up's link, as the phone gave it (trimmed, otherwise unchanged), or null when there
 * is none or it is not a phone number. Pass location.hash; a whole link works too. Never throws.
 * The number goes to checkCaller as it is: the 1600 rule removes +91, 0091 or a leading 0 itself.
 */
export function callerNumberFromLink(hash: string): string | null {
  const at = hash.indexOf("#");
  const fragment = at === -1 ? hash : hash.slice(at + 1);
  const values = fragment
    .split("&")
    .filter((part) => part.split("=", 1)[0] === "n")
    .map((part) => part.slice(2));
  if (values.length !== 1) return null; // none, or two numbers: not a link the pop-up made
  let number: string;
  try {
    // Not URLSearchParams: it reads a "+" that was not encoded as a space, and the number would lose its "+".
    number = decodeURIComponent(values[0] as string).trim();
  } catch {
    return null; // broken %-encoding
  }
  if (number.length > CALLER.linkMaxChars || !NUMBER.test(number)) return null;
  const digits = number.replace(/\D/g, "").replace(/^00/, "");
  if (digits.length < CALLER.linkMinDigits || digits.length > CALLER.linkMaxDigits) return null;
  return number;
}
