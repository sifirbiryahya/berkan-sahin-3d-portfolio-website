"use client";

import { useSyncExternalStore } from "react";

import { INTERACTION } from "@/config/interaction";

/** The media query, or null where there is none (an old browser, a test DOM). */
function pointerQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function"
    ? window.matchMedia(INTERACTION.hint.coarsePointerQuery)
    : null;
}

function subscribePointer(onChange: () => void): () => void {
  const query = pointerQuery();
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}
const isCoarsePointer = (): boolean => pointerQuery()?.matches ?? false;
const NEVER_COARSE_ON_SERVER = (): boolean => false;

/** The main pointer is a finger (a phone, a tablet): hints speak of taps, not clicks and keys. */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(subscribePointer, isCoarsePointer, NEVER_COARSE_ON_SERVER);
}
