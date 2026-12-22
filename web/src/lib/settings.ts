// Settings kept on this device only: the model server address, the report language, and whether the consent box on
// the Check a file screens starts ticked.
// Never store media, phone numbers, card numbers, OTPs, CVVs, PINs or credit limits here (CLAUDE.md rules 5 and 6).
import type { Lang, ServerHealth } from "@dfd/engine";

const SERVER_KEY = "dfd.server";
const LANG_KEY = "dfd.lang";
const CONSENT_KEY = "dfd.consentDefault";

/**
 * The model server address. Default: this site's own /api, which next.config.ts passes to the model server
 * (DFD_SERVER, or http://127.0.0.1:8000 on the laptop). Settings can set another https address, such as the one
 * server/run.sh prints.
 */
export function serverUrl(): string {
  if (typeof window === "undefined") return "";
  return savedServerUrl() || defaultServerUrl();
}

// The browser may block this site's storage (for example with cookies blocked): then nothing is saved, the
// defaults apply, and the page still opens.

export function setServerUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, "");
  try {
    if (clean) window.localStorage.setItem(SERVER_KEY, clean);
    else window.localStorage.removeItem(SERVER_KEY);
  } catch {
    // storage blocked: not saved
  }
}

/** The address typed in Settings, or "" when none is saved and serverUrl() uses the default. */
export function savedServerUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SERVER_KEY) ?? "";
  } catch {
    return ""; // storage blocked
  }
}

/** What serverUrl() gives when no address is saved: the build's NEXT_PUBLIC_DFD_SERVER, else this site's /api. */
export function defaultServerUrl(): string {
  if (typeof window === "undefined") return "";
  return process.env.NEXT_PUBLIC_DFD_SERVER || `${window.location.origin}/api`;
}

/**
 * Why this address cannot be used, as a sentence for the screen, or null when it can (an empty address means the
 * default). A page on https cannot call a plain http:// address, except on this computer (CLAUDE.md section 6).
 */
export function serverUrlProblem(url: string): string | null {
  const clean = url.trim();
  if (!clean) return null;
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return "Enter a full address that starts with https://";
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "Enter a full address that starts with https://";
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol === "http:" && !local && typeof window !== "undefined" && window.location.protocol === "https:") {
    return "This page is on https, so it cannot reach an http:// address. Use the https address the server prints.";
  }
  return null;
}

/** One plain line about the model server, from serverHealth(serverUrl()). Null health means it could not be reached. */
export function serverHealthLine(health: ServerHealth | null): string {
  if (!health) return "Could not reach the model server. The photo test still runs on this device.";
  const state = (name: string): string => {
    const value = health.models[name];
    if (value === "ready") return "ready";
    if (value === "loading" || value === "not loaded") return "loading";
    return value ? "not working" : "not on this server";
  };
  const busy = health.busy ? " Busy with another check." : "";
  return `Connected. Face-swap test ${state("face")}, voice test ${state("voice")}.${busy}`;
}

export function language(): Lang {
  if (typeof window === "undefined") return "en";
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(LANG_KEY);
  } catch {
    // storage blocked: English
  }
  return saved === "te" || saved === "hi" ? saved : "en";
}

export function setLanguage(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // storage blocked: not saved
  }
}

/**
 * Whether the "Also send this file to our server" box on the Check a file screens starts ticked. Off unless the user
 * turned it on in Settings (CLAUDE.md rule 7: that is their agreement). The box still shows on every check, and
 * unticking it there keeps that file on the device. Off when storage is blocked.
 */
export function consentDefault(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CONSENT_KEY) === "on";
  } catch {
    return false; // storage blocked: off
  }
}

export function setConsentDefault(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(CONSENT_KEY, "on");
    else window.localStorage.removeItem(CONSENT_KEY);
  } catch {
    // storage blocked: not saved, so it is off again after a reload
  }
}
