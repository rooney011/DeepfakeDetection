// Telugu and Hindi for every sentence the engine and the server can show (CLAUDE.md section 4, features 5 and 7).
// The English sentences in words.ts and server/app/main.py stay the source. Each table maps the exact English
// sentence to its translation. A few server sentences carry a number, so their keys hold {1}, {2}... slots.
// A sentence with no entry stays in English, so a missing translation never hides what the engine found.
// Only words change: numbers, ids, answers and the hash are copied as they are.

import type { CallerResult, Report } from "@dfd/contract";
import { hi } from "./hi";
import { te } from "./te";

export type Lang = "en" | "te" | "hi";

interface Template {
  pattern: RegExp;
  /** The slot number each capture group fills, in order. */
  slots: string[];
  say: string;
}

interface Compiled {
  exact: ReadonlyMap<string, string>;
  templates: readonly Template[];
}

const SLOT = /\{(\d)\}/g;
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function compile(table: Readonly<Record<string, string>>): Compiled {
  const exact = new Map<string, string>();
  const templates: Template[] = [];
  for (const [english, say] of Object.entries(table)) {
    const slots = [...english.matchAll(SLOT)].map((m) => m[1] as string);
    if (slots.length === 0) {
      exact.set(english, say);
      continue;
    }
    const literal = english.split(/\{\d\}/).map(escapeRegExp);
    templates.push({ pattern: new RegExp(`^${literal.join("(.+?)")}$`), slots, say });
  }
  return { exact, templates };
}

const TABLES: Readonly<Record<Exclude<Lang, "en">, Compiled>> = { te: compile(te), hi: compile(hi) };

function lookUp(table: Compiled, sentence: string): string | undefined {
  const exact = table.exact.get(sentence);
  if (exact !== undefined) return exact;
  for (const { pattern, slots, say } of table.templates) {
    const match = pattern.exec(sentence);
    if (match) return say.replace(SLOT, (_, n: string) => match[slots.indexOf(n) + 1] ?? "");
  }
  return undefined;
}

/** Where one sentence ends and the next begins, as in "... check. The photo has been compressed a lot ...". */
const SENTENCE_END = /(?<=[.!?])\s+(?=[A-Z])/;

/**
 * The sentence in Telugu or Hindi, or the same English sentence when there is no entry.
 * Text made of several known sentences (a quality finding with the compression sentence added) is translated
 * one sentence at a time. Any sentence with no entry stays in English.
 */
export function translate(sentence: string, lang: Lang): string {
  const table = lang === "en" ? undefined : TABLES[lang];
  if (table === undefined) return sentence;
  const whole = lookUp(table, sentence);
  if (whole !== undefined) return whole;
  const parts = sentence.split(SENTENCE_END);
  const said = parts.map((part) => lookUp(table, part));
  if (parts.length < 2 || said.every((s) => s === undefined)) return sentence;
  return parts.map((part, i) => said[i] ?? part).join(" ");
}

/**
 * True when the text has Telugu and Hindi entries: as a whole, or for every sentence in it. Only such text may
 * go into a PlainError (errors.ts), for example a server message the client passes on.
 */
export function canTranslate(text: string): boolean {
  if (text.trim() === "") return false;
  return Object.values(TABLES).every(
    (table) => lookUp(table, text) !== undefined || text.split(SENTENCE_END).every((part) => lookUp(table, part) !== undefined),
  );
}

/** The same report with its reason, next step, step reasons, findings and caller words translated. */
export function translateReport(report: Report, lang: Lang): Report {
  const { caller, ...rest } = report;
  return {
    ...rest,
    steps: report.steps.map((step) => ({
      ...step,
      why: translate(step.why, lang),
      result: { ...step.result, finding: translate(step.result.finding, lang) },
    })),
    reason: translate(report.reason, lang),
    nextStep: translate(report.nextStep, lang),
    ...(caller === undefined ? {} : { caller: translateCaller(caller, lang) }),
  };
}

/** The same caller result with its reasons and next step translated. The answer never changes. */
export function translateCaller(result: CallerResult, lang: Lang): CallerResult {
  return {
    ...result,
    reasons: result.reasons.map((reason) => translate(reason, lang)),
    nextStep: translate(result.nextStep, lang),
  };
}
