"use client";
// Airplane mode (CLAUDE.md section 4, feature 1: "A phone in airplane mode gives a full report").
// The root layout renders <OfflineSupport />. In a production build it registers web/public/sw.js, which keeps the
// pages, their scripts and the engine's own files on the phone, so the photo check runs with no network after one
// online visit. In `next dev` it removes any service worker a production run left on the same address, because a
// kept copy of the site would hide code changes.
//
// The service worker never touches /api/ (the model server) and never stores media: see web/public/sw.js.
import { engineFiles } from "@dfd/engine";
import { useEffect } from "react";
import { ENGINE_FILES } from "./engineFiles";

/** Every page of the site, kept at install so each one opens in airplane mode. */
export const OFFLINE_PAGES = [
  "/m",
  "/m/file",
  "/m/result",
  "/m/report",
  "/m/caller",
  "/m/person",
  "/m/popup",
  "/m/more",
  "/",
  "/check-file",
  "/check-person",
  "/check-caller",
  "/checks",
  "/reports",
  "/help",
  "/settings",
  "/caller",
] as const;

/** The service worker's caches all start with this. Other caches, such as the photo worker's "dfd-models", are left alone. */
export const SITE_CACHE_PREFIX = "dfd-site-";

/**
 * What the service worker fetches when it installs: the pages, the web manifest, and engineFiles(ENGINE_FILES), the
 * engine's own list of files a check needs offline (engine/src/assets.ts). That list includes the photo model, which
 * the photo worker also keeps in its own store "dfd-models": a second copy of about 24 MB. The service worker asks the
 * network first for these files, so a re-tuned model or an upgraded runtime still reaches the phone while it is online.
 * hand_landmarker.task is only for the live check, which needs the network anyway, but it is on the engine's list.
 */
export function offlineFiles(): string[] {
  return [...new Set<string>([...OFFLINE_PAGES, "/manifest.webmanifest", ...engineFiles(ENGINE_FILES)])];
}

/**
 * A name for this build, the same on every page: the hash in the name of Next.js's webpack runtime script, which
 * changes whenever any script changes. A new name makes the browser install the new service worker, which fetches
 * everything again and deletes the old copies.
 */
export function buildVersion(): string {
  for (const script of Array.from(document.scripts)) {
    const match = /\/_next\/static\/chunks\/webpack-([0-9a-f]+)\.js/.exec(script.src);
    if (match?.[1]) return match[1];
  }
  return "0";
}

/**
 * Registers the service worker, then asks it to fetch the engine files it does not have yet (about 75 MB the first
 * time, one file at a time, carrying on where it stopped on the next visit). Resolves to null where the browser has
 * no service workers (http on a network address, for example).
 */
export async function registerOffline(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const query = new URLSearchParams({ v: buildVersion(), files: JSON.stringify(offlineFiles()) });
  const registration = await navigator.serviceWorker.register(`/sw.js?${query}`, { scope: "/", updateViaCache: "none" });
  const ready = await navigator.serviceWorker.ready;
  ready.active?.postMessage("dfd-keep-files");
  return registration;
}

/** Removes this site's service worker and its caches. Used in `next dev`, where a kept copy would hide changes. */
export async function unregisterOffline(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));
  if (typeof caches === "undefined") return;
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(SITE_CACHE_PREFIX)).map((name) => caches.delete(name)));
}

/** Renders nothing. enabled: true only in a production build (the root layout decides). */
export function OfflineSupport({ enabled }: { enabled: boolean }): null {
  useEffect(() => {
    // Failing to register only means no airplane mode: the site itself works the same.
    void (enabled ? registerOffline() : unregisterOffline()).catch(() => undefined);
  }, [enabled]);
  return null;
}
