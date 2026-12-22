// Shared result format for the engine, the web app and the server.
// Frozen after Step 0 (BUILD.md section 5). Ask before changing anything here.

export type Kind = "photo" | "voice" | "video" | "live" | "caller";
export type Answer = "likely_manipulated" | "no_sign_found" | "inconclusive";
export type TestId =
  | "quality" | "photo" | "stability" | "origin"        // on the phone
  | "live_look" | "live_turn" | "live_hand"             // on the phone, live check
  | "face_swap" | "voice";                              // on the server, needs consent

export interface TestResult {
  id: TestId;
  source: "real" | "sample";
  status: "done" | "skipped" | "failed";
  probability: number | null;   // calibrated chance of a fake at 50/50 odds, 0 to 1
  sign: "strong_fake" | "weak_fake" | "none" | "not_useful";
  finding: string;              // one plain sentence for the user
  ms: number;
}
export interface Step {         // one line of the step log
  test: TestId;
  why: string;                  // why the agent picked it
  result: TestResult;
  likelihoodAfter: number;      // 0 to 1
}
export interface Report {
  id: string; kind: Kind; createdAt: string;
  answer: Answer; likelihood: number;
  manipulation: "ai_made_image" | "face_swap" | "ai_voice" | null;
  steps: Step[];
  reason: string;               // why this answer
  nextStep: string;             // one thing to do now
  sha256: string | null;        // of the original file, before any change
  caller?: CallerResult;        // separate from the fake check, never merged
}
export interface CallerInput {
  number?: string;
  claims: "bank" | "police_or_government" | "family_or_friend" | "company" | "other";
  asked: ("otp" | "cvv_or_pin" | "card_number" | "money" | "install_app" | "open_link" | "stay_on_call" | "nothing")[];
  detailsMatch: "yes" | "no" | "not_sure";   // user compares with their own bank app
}
export interface CallerResult {
  answer: "likely_scam" | "cannot_confirm";  // there is no "genuine"
  reasons: string[]; nextStep: string;
}
