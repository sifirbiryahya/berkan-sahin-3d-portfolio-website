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

/** A contact that counts as a command: a quick tap, or a press held a while but kept still. */
export type ContactKind = "tap" | "longPress";

export interface ContactLimits extends TapLimits {
  /** Held longer than `maxDurationMs` but not longer than this, and still: a long press. */
  longPressMaxMs: number;
}

/**
 * Is a finger or pen contact a tap (a command) rather than a scroll or a drag? It is when it hardly
 * moved and was short.
 */
export function isTap(
  down: PointerDown,
  up: PointerDown,
  limits: TapLimits = INTERACTION.tap,
): boolean {
  const moved = Math.hypot(up.x - down.x, up.y - down.y);
  return up.timeMs - down.timeMs <= limits.maxDurationMs && moved <= limits.maxMovePx;
}

/**
 * What a finished contact is. A press that stayed put for longer than a tap but no longer than
 * `longPressMaxMs` still selects the target (on a phone a slow tap is common, and the browser's own
 * long-press menu is suppressed on the canvas, so the press would otherwise do nothing at all).
 */
export function classifyContact(
  down: PointerDown,
  up: PointerDown,
  limits: ContactLimits = INTERACTION.tap,
): ContactKind | null {
  if (isTap(down, up, limits)) return "tap";
  return isTap(down, up, { ...limits, maxDurationMs: limits.longPressMaxMs }) ? "longPress" : null;
}

/** Pointer types that act by touching the screen (no hover, no right button). */
export function isTouchLike(pointerType: string): boolean {
  return pointerType === "touch" || pointerType === "pen";
}

interface Start extends PointerDown {
  id: number;
}

/**
 * Follows the pointers on the canvas to find out which contact is a tap. A second finger landing
 * while another is down spoils the tap of both (it is a pinch, docs/adr/0012), and the spoil lasts
 * until every finger is up: lifting the second finger first must not make the first finger's lift
 * look like a tap, and must not lose track of it either.
 */
export class TapTracker {
  private readonly active = new Set<number>();
  private start: Start | null = null;
  private spoiled = false;

  /**
   * A pointer went down. A primary pointer (the mouse, or the first finger of a gesture) starts a
   * fresh contact: whatever the tracker still held was lost (a `pointerup` that never arrived, a
   * stale touch id) and must not spoil this tap for good.
   */
  down(id: number, x: number, y: number, timeMs: number, isPrimary = false): void {
    if (isPrimary) this.reset();
    this.active.add(id);
    if (this.active.size > 1) {
      this.spoiled = true;
      return;
    }
    this.spoiled = false;
    this.start = { id, x, y, timeMs };
  }

  /** A pointer was lifted: what its contact was, or null (not a tap, or part of a pinch). */
  up(
    id: number,
    x: number,
    y: number,
    timeMs: number,
    limits: ContactLimits = INTERACTION.tap,
  ): ContactKind | null {
    if (!this.active.delete(id)) return null;
    const { start } = this;
    const kind =
      !this.spoiled && start !== null && start.id === id
        ? classifyContact(start, { x, y, timeMs }, limits)
        : null;
    if (this.active.size === 0) this.reset();
    return kind;
  }

  /** The browser took the pointer over (a scroll, a system gesture): that contact is no tap. */
  cancel(id: number): void {
    this.active.delete(id);
    this.spoiled = true;
    if (this.active.size === 0) this.reset();
  }

  /** Forgets every pointer (a mouse button released outside the window leaves a stale one). */
  reset(): void {
    this.active.clear();
    this.start = null;
    this.spoiled = false;
  }
}
