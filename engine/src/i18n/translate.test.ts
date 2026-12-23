import type { CallerInput, CallerResult, Report, TestId, TestResult } from "@dfd/contract";
import { sampleCallerResults, sampleReports } from "@dfd/contract/samples";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runAgent } from "../agent";
import type { Cause } from "../answer";
import { callWords } from "../call/room";
import { checkCaller } from "../caller";
import { CANNOT_OPEN } from "../photo/prepare";
import { COMPRESSED_A_LOT } from "../photo/quality";
import { remoteWords } from "../remote/client";
import { FORBIDDEN, result } from "../testing";
import { TESTS } from "../thresholds";
import * as words from "../words";
import { hi } from "./hi";
import { te } from "./te";
import { type Lang, canTranslate, translate, translateCaller, translateReport } from "./translate";

// ---------------------------------------------------------------------------------------------
// Every sentence the engine can write, built by calling words.ts for every kind, cause,
// manipulation and test id. The lists below fail to compile if a new value is added to a type.

const KINDS = ["photo", "voice", "video", "live"] as const satisfies readonly words.CheckKind[];
const CAUSES = [
  "confirmed", "one_strong_test", "signed_label", "all_clear", "poor_quality", "person_left", "instructions_not_followed", "needs_consent",
  "no_second_test", "tests_failed", "out_of_time", "nothing_ran", "mixed",
] as const satisfies readonly Cause[];
const MANIPULATIONS = ["ai_made_image", "face_swap", "ai_voice", null] as const satisfies readonly Report["manipulation"][];
const TEST_IDS = Object.keys(TESTS) as TestId[];

const everyKindListed: Exclude<words.CheckKind, (typeof KINDS)[number]> extends never ? true : never = true;
const everyCauseListed: Exclude<Cause, (typeof CAUSES)[number]> extends never ? true : never = true;
const everyManipulationListed: Exclude<Report["manipulation"], (typeof MANIPULATIONS)[number]> extends never
  ? true
  : never = true;

/** The words.ts functions this file knows how to call. A new one must be added to engineSentences. */
const WORD_FUNCTIONS = ["consentFinding", "consentWhy", "nextStepText", "reasonText", "whyText"];

const leaves = (value: unknown): string[] =>
  typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(leaves) : [];

function engineSentences(): string[] {
  const out = new Set<string>();
  for (const kind of KINDS) {
    for (const test of TEST_IDS) out.add(words.whyText(test, kind));
    for (const cause of CAUSES) {
      out.add(words.nextStepText(cause, kind));
      for (const m of MANIPULATIONS) out.add(words.reasonText(cause, kind, m));
    }
    out.add(words.consentWhy(kind));
    out.add(words.consentFinding(kind));
  }
  // Every fixed sentence and table: failedFinding, callerWords, photoWords, liveWords, and any added later.
  for (const value of Object.values(words)) if (typeof value !== "function") leaves(value).forEach((s) => out.add(s));
  return [...out];
}

// ---------------------------------------------------------------------------------------------
// Sentences from outside words.ts. Copied here; the tests below check the copies against the source files.

const repo = (path: string) => new URL(`../../../${path}`, import.meta.url);

/** server/app/main.py */
const SERVER_VOICE_WORDS = {
  strong_fake: "The voice test found strong signs that this voice was made by AI.",
  weak_fake: "The voice test found some signs that this voice was made by AI.",
  none: "The voice test found no sign that this voice was made by AI.",
};
const SERVER_FACE_WORDS = {
  weak_fake: "The face-swap test found some signs of a swapped face. This test is still being tuned.",
  none: "The face-swap test found no sign of a swapped face.",
};
const SERVER_NO_CONSENT = "Media is sent to our server only after you agree. Nothing was checked.";
/** Findings and error messages in main.py. {1}, {2} stand for numbers or details the server fills in. */
const SERVER_MESSAGES = [
  "No face was found in this photo.",
  "No face was found in this video.",
  "This video has no sound to check.",
  "The file is larger than 25 MB.",
  "The file is empty.",
  "This photo is too large. Please send a smaller copy.",
  "Could not read this image.",
  "Could not read this video.",
  "This video is {1} seconds long. Please send one of {2} seconds or less.",
  "The voice test is not ready yet ({1}). Try again in a minute.",
  "The face test is not ready yet ({1}). Try again in a minute.",
];
/** Voice clip errors from server/vendor/voice/src/inference.py, which the server passes on as the finding. */
const VOICE_CLIP_ERRORS = [
  "This clip is {1} s long. Please upload a clip between {2} and {3} seconds.",
  "Could not read the audio file ({1}).",
  "Less than {1} s of speech is left after trimming silence.",
];
/** remote/client.ts remoteWords. Thrown as PlainError, so they reach the report. {1} is the error number. */
const REMOTE_SENTENCES = [
  "Media is sent to our server only after you agree. Nothing was sent.",
  "No server address is set.",
  "Could not reach the model server. Check the connection and the server address.",
  "The model server took too long to answer.",
  "The model server sent an answer we could not read.",
  "The model server could not check this file (error {1}).",
];
/** Errors the photo model can raise, which a page may show (engine/src/photo). */
const ENGINE_ERRORS = [
  "The photo model could not start.",
  "This browser cannot draw images.",
  "Could not load the photo model ({1}).",
  "The photo model is not loaded.",
];
/** Sentences kept in a constant in engine/src/photo: one reaches a finding, one is thrown as a PlainError. */
const PHOTO_SENTENCES = [COMPRESSED_A_LOT, CANNOT_OPEN];
/** call/room.ts callWords: thrown as PlainError, so a page shows them when a call cannot start or ends. */
const CALL_SENTENCES = Object.values(callWords);
/** face/finder.ts: the one error a page may show when the face finder cannot load. */
const FACE_SENTENCES = ["The face finder could not start."];
/** Fixed labels from CLAUDE.md section 3: the three answers and the word "Sample". */
const LABELS = ["Likely manipulated", "No sign of manipulation found", "Inconclusive", "Sample"];

function sampleSentences(): string[] {
  const out = new Set<string>();
  for (const r of Object.values(sampleReports)) reportText(r).forEach((s) => out.add(s));
  for (const c of Object.values(sampleCallerResults)) callerText(c).forEach((s) => out.add(s));
  return [...out];
}

const SERVER_SENTENCES = [
  ...Object.values(SERVER_VOICE_WORDS),
  ...Object.values(SERVER_FACE_WORDS),
  SERVER_NO_CONSENT,
  ...SERVER_MESSAGES,
];
const ALL = [
  ...new Set([
    ...engineSentences(),
    ...SERVER_SENTENCES,
    ...VOICE_CLIP_ERRORS,
    ...ENGINE_ERRORS,
    ...REMOTE_SENTENCES,
    ...PHOTO_SENTENCES,
    ...CALL_SENTENCES,
    ...FACE_SENTENCES,
    ...sampleSentences(),
    ...LABELS,
  ]),
];
const TABLES = { te, hi } as const;

// ---------------------------------------------------------------------------------------------
// Helpers

function reportText(r: Report): string[] {
  return [r.reason, r.nextStep, ...r.steps.flatMap((s) => [s.why, s.result.finding]), ...(r.caller ? callerText(r.caller) : [])];
}
function callerText(c: CallerResult): string[] {
  return [...c.reasons, c.nextStep];
}
/** The report with every sentence blanked: what is left must never change. */
function withoutWords(r: Report): unknown {
  return {
    ...r,
    reason: "",
    nextStep: "",
    steps: r.steps.map((s) => ({ ...s, why: "", result: { ...s.result, finding: "" } })),
    caller: r.caller && { ...r.caller, reasons: r.caller.reasons.map(() => ""), nextStep: "" },
  };
}
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
/** A Python or TypeScript string with {expression} slots, as a pattern a table key must match. */
function sourcePattern(text: string, slot: RegExp): RegExp {
  const literal = text.split(slot).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${literal.join(".+?")}$`);
}
function expectSameSentences(fromSource: RegExp[], copied: string[], where: string) {
  for (const p of fromSource) expect(copied.some((c) => p.test(c)), `${where} has a new sentence: ${p}`).toBe(true);
  for (const c of copied) expect(fromSource.some((p) => p.test(c)), `${where} no longer says: ${c}`).toBe(true);
}
const slotsOf = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort();

// ---------------------------------------------------------------------------------------------

describe("the English sentences", () => {
  it("cover every function words.ts exports", () => {
    const functions = Object.entries(words).filter(([, v]) => typeof v === "function").map(([k]) => k).sort();
    expect(functions).toEqual(WORD_FUNCTIONS);
    expect(everyKindListed && everyCauseListed && everyManipulationListed).toBe(true);
  });

  it("include enough sentences to be the full list", () => {
    expect(engineSentences().length).toBeGreaterThan(90);
  });

  it("match server/app/main.py", () => {
    const source = readFileSync(repo("server/app/main.py"), "utf8");
    const dict = (name: string) => {
      const block = source.match(new RegExp(`^${name} = \\{([\\s\\S]*?)^\\}`, "m"))?.[1] ?? "";
      return Object.fromEntries([...block.matchAll(/"(\w+)":\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => [m[1], m[2]]));
    };
    expect(dict("VOICE_WORDS")).toEqual(SERVER_VOICE_WORDS);
    expect(dict("FACE_WORDS")).toEqual(SERVER_FACE_WORDS);
    expect(source).toMatch(new RegExp(`^NO_CONSENT = "${SERVER_NO_CONSENT.replace(/\./g, "\\.")}"$`, "m"));

    // Every finding and error message written as a string in main.py.
    const written = [...source.matchAll(/(?:HTTPException\(\d+,\s*|finding=)(f?)"((?:[^"\\]|\\.)*)"/g)].map((m) =>
      m[1] === "f" ? sourcePattern(m[2] as string, /\{[^}]*\}/) : sourcePattern(m[2] as string, /(?!)/),
    );
    expect(written.length).toBeGreaterThan(5);
    expectSameSentences(written, SERVER_MESSAGES, "server/app/main.py");
  });

  it.skipIf(!existsSync(repo("server/vendor/voice/src/inference.py")))("match the voice clip errors", () => {
    const source = readFileSync(repo("server/vendor/voice/src/inference.py"), "utf8");
    for (const part of ["s long. Please upload a clip between", "Could not read the audio file (", "s of speech is left after trimming silence."]) {
      expect(source).toContain(part);
    }
  });

  it("match the face finder's error in face/finder.ts", () => {
    const source = readFileSync(new URL("../face/finder.ts", import.meta.url), "utf8");
    for (const s of FACE_SENTENCES) expect(source).toContain(`"${s}"`);
  });

  it("match remoteWords in remote/client.ts", () => {
    const fromSource = Object.values(remoteWords).map((w) => (typeof w === "function" ? w(987654).replace("987654", "{1}") : w));
    expect([...fromSource].sort()).toEqual([...REMOTE_SENTENCES].sort());
  });

  // Only the photo code: its errors reach the page when the model cannot load. live/fit.ts is a tool for us.
  it("match the errors the photo code can raise", () => {
    const thrown: RegExp[] = [];
    const dir = new URL("../photo/", import.meta.url);
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
      for (const line of readFileSync(new URL(file, dir), "utf8").split("\n")) {
        if (!/new (Plain)?Error\(/.test(line)) continue;
        for (const m of line.matchAll(/"([A-Z][^"]*\.)"|`([A-Z][^`]*\.)`/g)) {
          thrown.push(m[1] ? sourcePattern(m[1], /(?!)/) : sourcePattern(m[2] as string, /\$\{[^}]*\}/));
        }
      }
    }
    expectSameSentences(thrown, ENGINE_ERRORS, "engine/src/photo");
  });

  it("never say something is real or genuine, and never say spam", () => {
    for (const s of [...ALL, ...Object.keys(te), ...Object.keys(hi)]) expect(s).not.toMatch(FORBIDDEN);
  });
});

describe.each(["te", "hi"] as const)("the %s table", (lang) => {
  const table = TABLES[lang];
  const script = lang === "te" ? /[\u0C00-\u0C7F]/ : /[\u0900-\u097F]/;
  const otherScript = lang === "te" ? /[\u0900-\u097F]/ : /[\u0C00-\u0C7F]/;
  const forbidden =
    lang === "te"
      ? /నిజ|అసల|ప్రామాణిక|వాస్తవ|స్పామ్|రియల్|జెన్యూ/ // real, actual, authentic, true, spam
      : /असल|सच|वास्तविक|प्रामाणिक|स्पैम|रियल|जेन्यु|जेनु/; // real, true, genuine, authentic, spam

  it("has an entry for every sentence the engine and the server can show", () => {
    const missing = ALL.filter((s) => !Object.hasOwn(table, s));
    expect(missing).toEqual([]);
  });

  it("has no entry for a sentence nobody writes any more", () => {
    const known = new Set(ALL);
    expect(Object.keys(table).filter((k) => !known.has(k))).toEqual([]);
  });

  it("translates every entry into the right script", () => {
    for (const [english, said] of Object.entries(table)) {
      expect(said, english).toMatch(script);
      expect(said, english).not.toMatch(otherScript);
      expect(said, english).not.toBe(english);
    }
  });

  it("keeps OTP, PIN, CVV, AI, 1600 and sizes as they are, and leaves no other English word", () => {
    const keep = ["OTP", "PIN", "CVV", "AI", "1600", "25 MB"];
    for (const [english, said] of Object.entries(table)) {
      for (const token of keep) if (english.includes(token)) expect(said, english).toContain(token);
      const latin = said.replace(/\{\d\}/g, "").match(/[A-Za-z]+/g) ?? [];
      for (const word of latin) expect(["OTP", "PIN", "CVV", "AI", "MB"], `${word} in: ${said}`).toContain(word);
    }
  });

  it("keeps every {n} slot and ends sentences the same way", () => {
    const stop = lang === "te" ? "." : "।";
    for (const [english, said] of Object.entries(table)) {
      expect(slotsOf(said), english).toEqual(slotsOf(english));
      if (english.endsWith(".")) expect(said.endsWith(stop), said).toBe(true);
    }
  });

  it("never uses a word for real, genuine or authentic, and never spam", () => {
    for (const said of Object.values(table)) {
      expect(said).not.toMatch(forbidden);
      expect(said).not.toMatch(FORBIDDEN);
    }
  });
});

describe("translate", () => {
  it("returns the table entry for each language and the same sentence for English", () => {
    const s = words.callerWords.asked.otp;
    expect(translate(s, "te")).toBe(te[s]);
    expect(translate(s, "hi")).toBe(hi[s]);
    expect(translate(s, "en")).toBe(s);
    for (const english of ALL) expect(translate(english, "en")).toBe(english);
  });

  it("falls back to English for a sentence with no entry", () => {
    for (const lang of ["te", "hi", "en"] as const) {
      expect(translate("A sentence nobody has translated yet.", lang)).toBe("A sentence nobody has translated yet.");
      expect(translate("", lang)).toBe("");
      expect(translate("constructor", lang)).toBe("constructor");
      expect(translate("toString", lang)).toBe("toString");
    }
    expect(translate(words.failedFinding, "ta" as Lang)).toBe(words.failedFinding);
  });

  it("fills numbers and details into server sentences", () => {
    const clip = "This clip is 1.4 s long. Please upload a clip between 2 and 60 seconds.";
    expect(translate(clip, "te")).toBe("ఈ క్లిప్ 1.4 సెకన్లు ఉంది. దయచేసి 2 నుంచి 60 సెకన్ల మధ్య ఉన్న క్లిప్ పంపండి.");
    expect(translate(clip, "hi")).toBe("यह क्लिप 1.4 सेकंड की है। 2 से 60 सेकंड के बीच की क्लिप भेजें।");
    expect(translate("The voice test is not ready yet (failed: OSError: disk (full)). Try again in a minute.", "hi")).toBe(
      "वॉइस टेस्ट अभी तैयार नहीं है (failed: OSError: disk (full))। एक मिनट बाद फिर से कोशिश करें।",
    );
    for (const lang of ["te", "hi"] as const) {
      for (const template of ALL.filter((s) => slotsOf(s).length > 0)) {
        const values = ["37", "8.5", "OSError"];
        const filled = template.replace(/\{(\d)\}/g, (_, n: string) => values[Number(n) - 1] as string);
        const said = translate(filled, lang);
        expect(said, filled).not.toBe(filled);
        expect(said).not.toMatch(/\{\d\}/);
        for (const n of slotsOf(template)) expect(said).toContain(values[Number(n.slice(1, -1)) - 1]);
      }
    }
  });

  it("translates a finding made of two known sentences one sentence at a time", () => {
    const joined = `${words.photoWords.qualityOk} ${COMPRESSED_A_LOT}`;
    for (const lang of ["te", "hi"] as const) {
      const table = TABLES[lang] as Readonly<Record<string, string>>;
      expect(translate(joined, lang)).toBe(`${table[words.photoWords.qualityOk]} ${table[COMPRESSED_A_LOT]}`);
      // One unknown sentence stays in English; the known one is still translated.
      expect(translate(`${COMPRESSED_A_LOT} Something new.`, lang)).toBe(`${table[COMPRESSED_A_LOT]} Something new.`);
      // Nothing known: the text comes back exactly as it was, spacing included.
      expect(translate("First new one.  Second new one.", lang)).toBe("First new one.  Second new one.");
      // A decimal point is not the end of a sentence.
      expect(translate("This clip is 1.4 s long. Please upload a clip between 2 and 60 seconds.", lang)).not.toContain("1.4 s long");
    }
  });

  it("says whether text can go into a PlainError: every sentence must have both entries", () => {
    for (const text of [
      CANNOT_OPEN,
      "This photo is too large. Please send a smaller copy.",
      remoteWords.httpError(404),
      "The voice test is not ready yet (loading). Try again in a minute.",
      `${words.photoWords.qualityOk} ${COMPRESSED_A_LOT}`,
    ]) {
      expect(canTranslate(text), text).toBe(true);
    }
    for (const text of ["Not Found", "", "  ", "This photo is too large.", `${CANNOT_OPEN} Something new.`, "constructor"]) {
      expect(canTranslate(text), text).toBe(false);
    }
  });

  it("does not treat a template as matching a different sentence", () => {
    expect(translate("This video is long.", "te")).toBe("This video is long.");
    expect(translate("Could not read the audio file.", "hi")).toBe("Could not read the audio file.");
  });
});

// Real reports from the agent, with findings from words.ts, plus the contract samples.
async function agentReports(): Promise<Report[]> {
  const done = (id: TestId, p: number | null, finding: string, extra: Partial<TestResult> = {}) => async () =>
    result(id, p, { source: "real", finding, ...extra });
  const base = { sha256: "abc123", id: "r", createdAt: "2026-12-22T12:00:00.000Z", now: () => 0 } as const;
  return Promise.all([
    // Photo, AI-made, confirmed by stability, face test refused.
    runAgent({
      ...base, kind: "photo", consent: false, hasFace: true,
      runners: {
        quality: done("quality", null, words.photoWords.qualityOk),
        photo: done("photo", 0.97, words.photoWords.strong),
        stability: done("stability", 0.93, words.photoWords.stabilityHeld),
        face_swap: done("face_swap", 0.5, SERVER_FACE_WORDS.none),
      },
    }),
    // Photo too small.
    runAgent({
      ...base, kind: "photo", consent: true, hasFace: false,
      runners: { quality: done("quality", null, words.photoWords.tooSmall, { sign: "not_useful" }) },
    }),
    // Voice note that fails.
    runAgent({
      ...base, kind: "voice", consent: true, hasFace: false,
      runners: { voice: async () => Promise.reject(new Error("network")) },
    }),
    // Live call where the person does not turn.
    runAgent({
      ...base, kind: "live", consent: false, hasFace: true, sha256: null,
      runners: {
        live_look: done("live_look", 0.4, words.liveWords.lookDone),
        live_turn: done("live_turn", null, words.liveWords.didNotTurn, { sign: "not_useful" }),
        live_hand: done("live_hand", 0.2, words.liveWords.steady),
      },
    }),
    // Video, nothing found.
    runAgent({
      ...base, kind: "video", consent: true, hasFace: true,
      runners: {
        quality: done("quality", null, words.photoWords.qualityOk),
        face_swap: done("face_swap", 0.05, SERVER_FACE_WORDS.none),
        voice: done("voice", 0.03, SERVER_VOICE_WORDS.none),
      },
    }),
  ]);
}

describe("translateReport", () => {
  it("translates every sentence in real reports and samples, and changes nothing else", async () => {
    const withCaller: Report = {
      ...sampleReports.inconclusive,
      caller: checkCaller({ claims: "bank", number: "+91 98765 43210", asked: ["otp", "money"], detailsMatch: "yes" }),
    };
    const reports = [...(await agentReports()), ...Object.values(sampleReports), withCaller];
    expect(new Set(reports.map((r) => r.answer)).size).toBe(3);

    for (const report of reports) {
      deepFreeze(report);
      for (const lang of ["te", "hi"] as const) {
        const out = translateReport(report, lang);
        expect(withoutWords(out)).toEqual(withoutWords(report));
        expect(out.sha256).toBe(report.sha256);
        expect(out.answer).toBe(report.answer);
        expect(out.likelihood).toBe(report.likelihood);
        expect(out.steps.map((s) => s.likelihoodAfter)).toEqual(report.steps.map((s) => s.likelihoodAfter));
        const before = reportText(report);
        const after = reportText(out);
        expect(after).toEqual(before.map((s) => translate(s, lang)));
        for (const [i, s] of after.entries()) expect(s, before[i]).not.toBe(before[i]);
      }
      expect(translateReport(report, "en")).toEqual(report);
      expect(JSON.stringify(translateReport(report, "en"))).not.toMatch(FORBIDDEN);
    }
  });

  it("keeps a sentence it does not know in English, and adds no caller when there is none", () => {
    const report: Report = structuredClone(sampleReports.no_sign_found);
    report.steps[0]!.result.finding = "A finding from a test added later.";
    const out = translateReport(report, "te");
    expect(out.steps[0]!.result.finding).toBe("A finding from a test added later.");
    expect(out.reason).toBe(te[report.reason]);
    expect("caller" in out).toBe(false);
  });
});

describe("translateCaller", () => {
  const claims: CallerInput["claims"][] = ["bank", "police_or_government", "family_or_friend", "company", "other"];
  const asked: CallerInput["asked"][] = [
    ["nothing"], ["otp"], ["cvv_or_pin"], ["card_number"], ["install_app"], ["money"], ["open_link"], ["stay_on_call"],
    ["otp", "money", "open_link", "stay_on_call", "install_app", "card_number", "cvv_or_pin"],
  ];
  const details: CallerInput["detailsMatch"][] = ["yes", "no", "not_sure"];

  it("translates every reason and the next step, and never changes the answer", () => {
    for (const c of claims) for (const a of asked) for (const d of details) for (const number of [undefined, "1600123456", "9876543210"]) {
      const original = deepFreeze(checkCaller({ claims: c, asked: a, detailsMatch: d, number }));
      for (const lang of ["te", "hi"] as const) {
        const out = translateCaller(original, lang);
        expect(out.answer).toBe(original.answer);
        expect(out.reasons).toHaveLength(original.reasons.length);
        for (const [i, s] of callerText(out).entries()) expect(s).not.toBe(callerText(original)[i]);
      }
      expect(translateCaller(original, "en")).toEqual(original);
    }
  });

  it("translates the sample caller results", () => {
    for (const r of Object.values(sampleCallerResults)) {
      expect(translateCaller(r, "hi").reasons).toEqual(r.reasons.map((s) => hi[s]));
      expect(translateCaller(r, "te").nextStep).toBe(te[r.nextStep]);
    }
  });
});
