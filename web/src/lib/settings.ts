// Settings kept on this device only: the model server address and the report language.
// Never store media, phone numbers, card numbers, OTPs, CVVs, PINs or credit limits here (CLAUDE.md rules 5 and 6).
import type { Lang, ServerHealth } from "@dfd/engine";

const SERVER_KEY = "dfd.server";
const LANG_KEY = "dfd.lang";

/**
 * The model server address. Default: this site's own /api, which next.config.ts passes to the model server
 * (DFD_SERVER, or http://127.0.0.1:8000 on the laptop). Settings can set another https address, such as the one
 * server/run.sh prints.
 */
export function serverUrl(): string {
  if (typeof window === "undefined") return "";
  return savedServerUrl() || defaultServerUrl();
}

export function setServerUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, "");
  if (clean) window.localStorage.setItem(SERVER_KEY, clean);
  else window.localStorage.removeItem(SERVER_KEY);
}

/** The address typed in Settings, or "" when none is saved and serverUrl() uses the default. */
export function savedServerUrl(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(SERVER_KEY) ?? "";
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
  const saved = window.localStorage.getItem(LANG_KEY);
  return saved === "te" || saved === "hi" ? saved : "en";
}

export function setLanguage(lang: Lang): void {
  window.localStorage.setItem(LANG_KEY, lang);
}
