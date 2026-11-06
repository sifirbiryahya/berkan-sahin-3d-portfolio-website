"use client";

import { useSyncExternalStore } from "react";

import { REDUCED_MOTION_QUERY } from "@/config/scene";
import { resolveReducedMotion } from "@/lib/motionPreference";
import { useSettingsStore } from "@/store/settings";

function subscribeToOs(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const osAsksForLess = (): boolean =>
  typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_MOTION_QUERY).matches : false;
/** The server and the hydration render assume full motion: nothing differs between them. */
const NEVER_ON_SERVER = (): boolean => false;

/**
 * The single answer to "should this move less?": the operating system's request and the
 * "Hareketi azalt" setting combined (`resolveReducedMotion`). True means less motion. It follows
 * both sources live. Use it instead of `motion/react`'s `useReducedMotion`, which sees the
 * operating system only. (The 3D layer imports it from here too: this file is React only, no DOM
 * components.)
 */
export function useMotionPreference(): boolean {
  const os = useSyncExternalStore(subscribeToOs, osAsksForLess, NEVER_ON_SERVER);
  const setting = useSettingsStore((state) => state.motion);
  return resolveReducedMotion({ os, setting });
}
