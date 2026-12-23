"use client";

// Uses the whole phone screen. An installed app already opens without the browser's bars (manifest.webmanifest,
// display "fullscreen"). In a normal browser tab a page may only go full screen after a touch, so the first tap on a
// phone screen asks for it; the address bar, tabs and navigation buttons then hide. Swiping down leaves it, as always.
import { useEffect } from "react";

const installed = (): boolean =>
  window.matchMedia("(display-mode: fullscreen)").matches ||
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function FullScreen() {
  useEffect(() => {
    // Phones and tablets only: a desktop browser keeps its window.
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const enter = () => {
      const root = document.documentElement;
      if (installed() || document.fullscreenElement || !document.fullscreenEnabled || !root.requestFullscreen) return;
      // A refusal (for example while a permission question is open) is fine: the next tap asks again.
      void root.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
    };
    document.addEventListener("pointerup", enter);
    return () => document.removeEventListener("pointerup", enter);
  }, []);
  return null;
}
