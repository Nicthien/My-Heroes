"use client";

import { useSyncExternalStore } from "react";
import { DISPLAY_PREFERENCE_EVENT, areAnimationsEnabled, getRenderQuality } from "./displayPreferences";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION);
  window.addEventListener(DISPLAY_PREFERENCE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(DISPLAY_PREFERENCE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    media.removeEventListener("change", onChange);
  };
}

/** Whether decorative, endless animations may run, from the player's display options. */
export function useAmbientAnimations(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => areAnimationsEnabled() && getRenderQuality() !== "performance" && !window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}
