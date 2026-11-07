import { CAMERA } from "@/config/camera";

import { clamp } from "./rigMath";

/**
 * The zoom of the follow camera in one place (docs/adr/0012): the wheel and a two-finger pinch both
 * move the same goal, which the camera rig eases towards. Pure (no DOM, no three.js), so it is
 * unit-tested. The goal is an orbit distance kept inside `CAMERA.distance`; the screen's fit scale
 * (`framing.ts`) is applied on top by the rig, so the limits hold on a phone as well.
 */

/** `WheelEvent.deltaMode` values. */
const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;
const PINCH_POINTERS = 2;

/** A wheel delta in pixels, whatever unit the browser reports it in (pixels, lines or pages). */
export function wheelPixels(delta: number, deltaMode: number): number {
  if (deltaMode === DOM_DELTA_LINE) return delta * CAMERA.wheelLinePixels;
  if (deltaMode === DOM_DELTA_PAGE) return delta * CAMERA.wheelPagePixels;
  return delta;
}

/** A zoom distance inside the allowed range. */
export function clampZoom(distance: number): number {
  return clamp(distance, CAMERA.distance.min, CAMERA.distance.max);
}

/** Zoom in/out: the new distance after a wheel movement, kept inside the allowed range. */
export function zoomDistance(current: number, wheelNotches: number): number {
  return clampZoom(current + wheelNotches * CAMERA.wheelZoomStep);
}

/**
 * The distance after a pinch: fingers spreading (span grows) bring the camera closer in proportion,
 * fingers closing push it away. `startSpan` is floored so a tiny start span cannot explode.
 */
export function pinchDistance(startZoom: number, startSpan: number, span: number): number {
  const base = Math.max(startSpan, CAMERA.pinch.minStartDistancePx);
  const now = Math.max(span, 1);
  return clampZoom((startZoom * base) / now);
}

interface Contact {
  id: number;
  x: number;
  y: number;
}

/** The zoom goal, fed by the wheel and by pointers. */
export class ZoomControl {
  /** The distance the camera eases towards. */
  goal: number;
  private carry = 0;
  private readonly first: Contact = { id: -1, x: 0, y: 0 };
  private readonly second: Contact = { id: -1, x: 0, y: 0 };
  private touching = 0;
  private startSpan = 0;
  private startZoom = 0;

  constructor(initial: number = CAMERA.distance.default) {
    this.goal = clampZoom(initial);
  }

  /** Is a two-finger pinch running? */
  get pinching(): boolean {
    return this.touching === PINCH_POINTERS;
  }

  /** A trackpad sends many small deltas: they add up, and one step is made per notch's worth. */
  wheel(deltaY: number, deltaMode: number): void {
    this.carry += wheelPixels(deltaY, deltaMode);
    const notches = Math.trunc(this.carry / CAMERA.wheelPixelsPerNotch);
    this.carry -= notches * CAMERA.wheelPixelsPerNotch;
    if (notches !== 0) this.goal = zoomDistance(this.goal, notches);
  }

  /**
   * A finger (or pen) went down. The second one starts a pinch; a third is ignored. A primary
   * pointer is the first finger of a new gesture: fingers still held from a lost `pointerup` are
   * forgotten, so a stale id cannot block the pinch for good.
   */
  pointerDown(id: number, x: number, y: number, isPrimary = false): void {
    if (isPrimary) this.reset();
    if (this.touching === 0) {
      this.set(this.first, id, x, y);
      this.touching = 1;
    } else if (this.touching === 1 && id !== this.first.id) {
      this.set(this.second, id, x, y);
      this.touching = PINCH_POINTERS;
      this.startSpan = this.span();
      this.startZoom = this.goal;
    }
  }

  pointerMove(id: number, x: number, y: number): void {
    if (this.touching === 0) return;
    if (id === this.first.id) this.set(this.first, id, x, y);
    else if (this.touching === PINCH_POINTERS && id === this.second.id) {
      this.set(this.second, id, x, y);
    } else return;
    if (this.pinching) this.goal = pinchDistance(this.startZoom, this.startSpan, this.span());
  }

  /** A finger lifted or was cancelled. The pinch ends; the finger left behind starts nothing new. */
  pointerUp(id: number): void {
    if (this.touching === 0) return;
    if (id === this.first.id) {
      if (this.touching === PINCH_POINTERS)
        this.set(this.first, this.second.id, this.second.x, this.second.y);
      else this.first.id = -1;
    } else if (!(this.touching === PINCH_POINTERS && id === this.second.id)) return;
    this.second.id = -1;
    this.touching -= 1;
  }

  /** Forgets every finger (the canvas lost them, or the page was hidden). */
  reset(): void {
    this.touching = 0;
    this.first.id = -1;
    this.second.id = -1;
  }

  private span(): number {
    return Math.hypot(this.second.x - this.first.x, this.second.y - this.first.y);
  }

  private set(contact: Contact, id: number, x: number, y: number): void {
    contact.id = id;
    contact.x = x;
    contact.y = y;
  }
}
