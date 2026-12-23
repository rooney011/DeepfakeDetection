// Every sentence the engine writes, in plain English. Fixed templates: no AI writes these.
// Telugu and Hindi come later, checked by a speaker on the team (BUILD.md, Report).

import type { Kind, Report, TestId } from "@dfd/contract";
import type { Cause } from "./answer";

export type CheckKind = Exclude<Kind, "caller">;

const thing: Record<CheckKind, string> = {
  photo: "photo",
  voice: "voice note",
  video: "video",
  live: "call",
};

export function whyText(test: TestId, kind: CheckKind): string {
  switch (test) {
    case "quality":
      return `First check that the ${thing[kind]} is clear enough to test.`;
    case "photo":
      return "The photo test is the most useful test now, and it runs on this phone.";
    case "stability":
      return "Check that a small change to the photo does not flip the answer.";
    case "origin":
      return `Look for a label that says where the ${thing[kind]} came from.`;
    case "live_look":
      return "Learn how this person's face looks when they face the camera.";
    case "live_turn":
      return "Ask for a head turn. A swapped face often breaks when the head turns.";
    case "live_hand":
      return "Ask for a hand across the face. A swapped face is often drawn over the fingers.";
    case "face_swap":
      return `There is a face in the ${thing[kind]}, so a face-swap test helps.`;
    case "voice":
      return "Check the voice for signs that it was made by AI.";
  }
}

export const consentWhy = (kind: CheckKind): string =>
  `This test would help, but it sends the ${thing[kind]} to our server, and you did not allow that.`;

export const consentFinding = (kind: CheckKind): string =>
  `Skipped. This test sends the ${thing[kind]} to our server, and you did not allow that.`;

export const failedFinding = "This test could not finish.";
export const badResultFinding = "This test gave a result we cannot use.";
export const timeoutFinding = "This test took too long and was stopped.";

const confirmedReason: Record<NonNullable<Report["manipulation"]> | "unknown", string> = {
  ai_made_image: "Strong signs that this image was made by AI, and a second test agreed.",
  face_swap: "Strong signs of a swapped face, and a second test agreed.",
  ai_voice: "Strong signs that this voice was made by AI, and a second test agreed.",
  unknown: "Strong signs of manipulation, and a second test agreed.",
};

export function reasonText(cause: Cause, kind: CheckKind, manipulation: Report["manipulation"]): string {
  switch (cause) {
    case "confirmed":
      return confirmedReason[manipulation ?? "unknown"];
    case "one_strong_test":
      return "The voice test found strong signs that this voice was made by AI. No second test could confirm it.";
    case "signed_label":
      return "This file carries a signed label from its maker saying it was made with AI.";
    case "all_clear":
      return "Every test that applies found no sign of manipulation. No test can prove that nothing was changed.";
    case "poor_quality":
      return `The ${thing[kind]} is too small or too blurred to test well.`;
    case "person_left":
      return "The other person left the call before the check finished. That is a warning, not proof.";
    case "instructions_not_followed":
      return "The person did not follow the instructions. That is a warning, not proof.";
    case "needs_consent":
      return `A test that could help needs your permission to send the ${thing[kind]} to our server.`;
    case "no_second_test":
      return "One test found strong signs of manipulation, but no second test could confirm it.";
    case "tests_failed":
      return "Some tests could not finish, so there is not enough to go on.";
    case "out_of_time":
      return "The check ran out of time before it found a clear answer.";
    case "nothing_ran":
      return `No test could run on this ${thing[kind]}.`;
    case "mixed":
      return "The tests found no clear sign either way.";
  }
}

export function nextStepText(cause: Cause, kind: CheckKind): string {
  switch (cause) {
    case "confirmed":
    case "one_strong_test":
    case "signed_label":
      return kind === "live"
        ? "End the call. Do not send money or share anything. Contact the person on a number you already know."
        : "Do not forward it or act on it. Ask the sender where it came from.";
    case "all_clear":
      return "If it asks you to send money or act fast, still check with the person another way first.";
    case "poor_quality":
      return "Ask the sender for the original file, then check again.";
    case "person_left":
    case "instructions_not_followed":
      return "Do not act on anything from this call until you can check with the person another way.";
    case "needs_consent":
      return kind === "live"
        ? "Allow the voice test and run the check again, or check with the person another way."
        : "Allow the server test, or ask the person to join a live check.";
    case "no_second_test":
      return kind === "live"
        ? "Run the live check again, or contact the person on a number you already know."
        : "Ask where it came from, or ask the person to join a live check.";
    case "tests_failed":
      return "Check your connection and try again.";
    case "out_of_time":
      return "Try again. If it keeps happening, check with the person another way.";
    case "nothing_ran":
      return "Try a different file, or check with the person another way.";
    case "mixed":
      return "Check with the person another way, such as calling a number you already know.";
  }
}

// Caller check. Never names the caller's number, and never says a caller is genuine.

export const callerWords = {
  asked: {
    otp: "They asked for an OTP. Your bank will never ask for one on a call.",
    cvv_or_pin: "They asked for your CVV or PIN. Your bank will never ask for these.",
    card_number: "They asked for your card number. Your bank will never ask for it on a call.",
    install_app: "They asked you to install an app. Scammers use apps to take control of your phone.",
  },
  detailsDoNotMatch: "Their details do not match your bank app.",
  notBankNumber: "They say they are your bank, but the number does not start with 1600. Banks in India must make service calls from 1600 numbers.",
  warnings: {
    money: "They asked you to send money. Do not send any until you have checked.",
    open_link: "They asked you to open a link. Do not open it.",
    stay_on_call: "They asked you to stay on the call. Scammers do this so you cannot check. You can hang up.",
  },
  police: "Police and government officers do not arrest anyone or ask for money over a phone or video call.",
  detailsMatchProveNothing: "Their details match your bank app, but some scammers know these details too, so this proves nothing.",
  nothingProves: "Nothing they said proves who they are.",
  nextStep: "Hang up and call the number printed on your card.",
} as const;

// Photo test findings.

export const photoWords = {
  qualityOk: "The photo is large and clear enough to check.",
  tooSmall: "The photo is too small to check well.",
  tooBlurred: "The photo is too blurred to check well.",
  strong: "The photo test found strong signs that this image was made by AI.",
  some: "The photo test found some signs that this image was made by AI.",
  unclear: "The photo test found no clear sign either way.",
  none: "The photo test found no sign that this image was made by AI.",
  stabilityHeld: "The sign held after a small change to the photo.",
  stabilityBroke: "The sign went away after a small change to the photo, so we do not trust it.",
} as const;

// Origin label findings (checks/origin.ts): what the file's own C2PA label says, and which check failed.
// Never "real", "genuine" or "authentic" (CLAUDE.md rule 2), and the label is never called proof.
// {1} is the signer's organisation from the verified certificate, as plain text, for example "Google LLC".

export const originWords = {
  none: "This file carries no origin label. Most files do not.",
  unreadable: "This file has an origin label that we could not read.",
  aiSigned: "The file's own label, signed by {1}, says it was made with AI.",
  aiSignedNoName: "The file's own signed label says it was made with AI.",
  aiChanged: "The file's own label says it was made with AI, but the file was changed after it was signed.",
  aiUnconfirmed: "The file's own label says it was made with AI, but we could not confirm who signed it.",
  camera: "The file's own label, signed by {1}, says it came from a camera.",
  notAi: "The file's own label, signed by {1}, does not say it was made with AI.",
  notAiNoName: "The file's own signed label does not say it was made with AI.",
  unconfirmed: "The file has an origin label, but we could not confirm who signed it or that the file is unchanged.",
} as const;

// Live check: instructions for the other person, and findings.

export const liveWords = {
  look: "Please look straight at the camera.",
  turn: "Please turn your head slowly to one side, then back.",
  hand: "Please pass your hand slowly across your face.",
  again: "Sorry, we did not see that. Please try once more.",
  /** The voice test in the live call: the other person speaks while about 8 seconds of the call's sound is recorded. */
  count: "Please count from one to ten out loud.",
  noSound: "No sound came from the other person to test.",
  lookDone: "We learned how this face looks when facing the camera.",
  noFace: "No face was seen on the call.",
  didNotTurn: "The person did not turn their head far enough.",
  noHand: "We did not see a hand pass across the face.",
  steady: "The face stayed steady during the move.",
  someGlitches: "The face flickered or jumped a little during the move.",
  manyGlitches: "The face broke up or jumped during the move, which swapped faces often do.",
} as const;
