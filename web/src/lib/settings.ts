// Settings kept on this device only: the model server address and the report language.
// Never store media, phone numbers, card numbers, OTPs, CVVs, PINs or credit limits here (CLAUDE.md rules 5 and 6).
import type { Lang } from "@dfd/engine";

const SERVER_KEY = "dfd.server";
const LANG_KEY = "dfd.lang";

/**
 * The model server address. Default: this site's own /api, which next.config.ts passes to the model server
 * (DFD_SERVER, or http://127.0.0.1:8000 on the laptop). Settings can set another https address, such as the one
 * server/run.sh prints.
 */
export function serverUrl(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(SERVER_KEY) || process.env.NEXT_PUBLIC_DFD_SERVER || `${window.location.origin}/api`;
}

export function setServerUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, "");
  if (clean) window.localStorage.setItem(SERVER_KEY, clean);
  else window.localStorage.removeItem(SERVER_KEY);
}

export function language(): Lang {
  if (typeof window === "undefined") return "en";
  const saved = window.localStorage.getItem(LANG_KEY);
  return saved === "te" || saved === "hi" ? saved : "en";
}

export function setLanguage(lang: Lang): void {
  window.localStorage.setItem(LANG_KEY, lang);
}
