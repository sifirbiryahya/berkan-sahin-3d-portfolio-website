import { INTERACTION } from "@/config/interaction";

/** Where and when a pointer went down. */
export interface PointerDown {
  x: number;
  y: number;
  timeMs: number;
}

export interface TapLimits {
  maxDurationMs: number;
  maxMovePx: number;
}

/**
 * Is a finger or pen contact a tap (a command) rather than a scroll, a drag or a long press? It is
 * when it was short and hardly moved. A long press is left to `contextmenu`, which the page
 * suppresses on the canvas and ignores for touch (the tap already did the work).
 */
export function isTap(
  down: PointerDown,
  up: PointerDown,
  limits: TapLimits = INTERACTION.tap,
): boolean {
  const moved = Math.hypot(up.x - down.x, up.y - down.y);
  return up.timeMs - down.timeMs <= limits.maxDurationMs && moved <= limits.maxMovePx;
}

/** Pointer types that act by touching the screen (no hover, no right button). */
export function isTouchLike(pointerType: string): boolean {
  return pointerType === "touch" || pointerType === "pen";
}
