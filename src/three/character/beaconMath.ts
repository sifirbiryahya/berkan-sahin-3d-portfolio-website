import { CHARACTER } from "@/config/character";
import { degToRad } from "@/lib/geometry";

/**
 * Pure maths of the character beacon (docs/adr/0012): how big the character is on the screen, how
 * visible the beacon is for that size, and how many metres one screen pixel is at the character's
 * depth (the beacon is drawn in pixels and scaled by this, so it keeps its size at any distance).
 */

const HALF = 1 / 2;
const FULL_TURN = Math.PI * 2;

/** Metres covered by one screen pixel at `depthM` in front of the camera. */
export function metresPerPixel(depthM: number, viewHeightPx: number, fovDeg: number): number {
  return (2 * depthM * Math.tan(degToRad(fovDeg) * HALF)) / viewHeightPx;
}

/** How tall `heightM` appears on the screen at `depthM`, in pixels. */
export function screenHeightPx(
  heightM: number,
  depthM: number,
  viewHeightPx: number,
  fovDeg: number,
): number {
  return heightM / metresPerPixel(depthM, viewHeightPx, fovDeg);
}

/**
 * Opacity share of the beacon for a character of this height on the screen: 0 from `showBelowPx`
 * up, 1 once it is `fadePx` smaller, a straight ramp in between.
 */
export function beaconVisibility(heightPx: number): number {
  const { showBelowPx, fadePx } = CHARACTER.beacon;
  return Math.min(Math.max((showBelowPx - heightPx) / fadePx, 0), 1);
}

/** Scale of the breathing ring at a time (1 under reduced motion). */
export function beaconPulse(timeS: number, reducedMotion: boolean): number {
  if (reducedMotion) return 1;
  const { pulseAmplitude, pulsePeriodS } = CHARACTER.beacon;
  return 1 + pulseAmplitude * Math.sin((timeS / pulsePeriodS) * FULL_TURN);
}
