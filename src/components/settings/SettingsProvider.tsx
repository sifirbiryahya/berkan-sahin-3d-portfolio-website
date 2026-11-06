"use client";

import { MotionConfig } from "motion/react";
import { useEffect, type ReactNode } from "react";

import { MOTION_ATTRIBUTE } from "@/config/settings";
import { useMotionPreference } from "@/lib/useMotionPreference";
import { useSettingsStore } from "@/store/settings";

/**
 * Loads the saved settings once on the client and applies the ones that are global:
 * - the settings store is hydrated from localStorage in an effect (the first render is always the
 *   defaults, so the server HTML and the hydration agree);
 * - reduced motion (the operating system's request or the "Hareketi azalt" setting) sets
 *   `data-motion="reduce"` on <html>, which globals.css mirrors from the prefers-reduced-motion
 *   block, and tells `motion/react` (MotionConfig) to drop transform and layout animations.
 * It imports nothing from the 3D layer.
 */
export function SettingsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const reduce = useMotionPreference();

  useEffect(() => {
    useSettingsStore.getState().hydrate();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (reduce) root.setAttribute(MOTION_ATTRIBUTE.name, MOTION_ATTRIBUTE.reduce);
    else root.removeAttribute(MOTION_ATTRIBUTE.name);
  }, [reduce]);

  return <MotionConfig reducedMotion={reduce ? "always" : "user"}>{children}</MotionConfig>;
}
