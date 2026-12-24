import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";

import {
  beaconIdleFactors,
  beaconPresence,
  beaconPulse,
  beaconVisibility,
  metresPerPixel,
  screenHeightPx,
} from "./beaconMath";

describe("metresPerPixel and screenHeightPx", () => {
  it("cover the view height at the depth: 90 degrees sees twice the depth", () => {
    expect(metresPerPixel(10, 100, 90)).toBeCloseTo(0.2);
    expect(screenHeightPx(2, 10, 100, 90)).toBeCloseTo(10);
  });

  it("a farther character is smaller on the screen, a taller screen shows it larger", () => {
    expect(screenHeightPx(2, 40, 800, 48)).toBeLessThan(screenHeightPx(2, 20, 800, 48));
    expect(screenHeightPx(2, 20, 1600, 48)).toBeCloseTo(2 * screenHeightPx(2, 20, 800, 48));
  });
});

describe("beaconVisibility", () => {
  const { showBelowPx, fadePx } = CHARACTER.beacon;

  it("is off for a character that is big enough", () => {
    expect(beaconVisibility(showBelowPx)).toBe(0);
    expect(beaconVisibility(showBelowPx * 3)).toBe(0);
  });

  it("is fully on once the character is fadePx smaller, and ramps in between", () => {
    expect(beaconVisibility(showBelowPx - fadePx)).toBe(1);
    expect(beaconVisibility(0)).toBe(1);
    expect(beaconVisibility(showBelowPx - fadePx / 2)).toBeCloseTo(0.5);
  });
});

describe("beaconPulse", () => {
  it("is still under reduced motion", () => {
    for (const time of [0, 0.3, 5]) expect(beaconPulse(time, true)).toBe(1);
  });

  it("breathes around 1 by the configured amplitude, once per period", () => {
    const { pulseAmplitude, pulsePeriodS } = CHARACTER.beacon;
    expect(beaconPulse(0, false)).toBeCloseTo(1);
    expect(beaconPulse(pulsePeriodS / 4, false)).toBeCloseTo(1 + pulseAmplitude);
    expect(beaconPulse(pulsePeriodS, false)).toBeCloseTo(1);
  });
});

describe("the idle beacon", () => {
  const { idle } = CHARACTER.beacon;

  it("is faint and small when idle, full when moving", () => {
    expect(beaconIdleFactors(0)).toEqual({ opacity: idle.opacity, scale: idle.scale });
    expect(beaconIdleFactors(1)).toEqual({ opacity: 1, scale: 1 });
  });

  it("stays stronger at night while idle, and is full when moving", () => {
    const { idleOpacity } = CHARACTER.beacon.night;
    expect(idleOpacity).toBeGreaterThan(idle.opacity);
    expect(beaconIdleFactors(0, 1)).toEqual({ opacity: idleOpacity, scale: idle.scale });
    expect(beaconIdleFactors(1, 1)).toEqual({ opacity: 1, scale: 1 });
  });

  it("eases between the two over fadeS, and never overshoots", () => {
    expect(beaconPresence(1, false, idle.fadeS / 2, false)).toBeCloseTo(0.5);
    expect(beaconPresence(0, true, idle.fadeS / 4, false)).toBeCloseTo(0.25);
    expect(beaconPresence(0.9, true, idle.fadeS, false)).toBe(1);
    expect(beaconPresence(0.1, false, idle.fadeS, false)).toBe(0);
  });

  it("jumps to the end state under reduced motion", () => {
    expect(beaconPresence(1, false, 0, true)).toBe(0);
    expect(beaconPresence(0, true, 0, true)).toBe(1);
  });
});
