import { Color } from "three";
import { describe, expect, it } from "vitest";

import { LIGHTING } from "@/config/lighting";
import { DAY_KEYFRAMES, TIME_OF_DAY_PRESET_HOURS, TIME_OF_DAY_TIMING } from "@/config/timeOfDay";

import {
  aimDayState,
  createDayState,
  createPaletteAt,
  hourForSetting,
  localHour,
  stepDayState,
  wrapHour,
} from "./timeOfDay";

const close = (a: Color, b: Color) => {
  expect(a.r).toBeCloseTo(b.r, 5);
  expect(a.g).toBeCloseTo(b.g, 5);
  expect(a.b).toBeCloseTo(b.b, 5);
};

describe("the keyframes", () => {
  it("rise through the day from 0 to 24, and midnight looks the same on both ends", () => {
    const hours = DAY_KEYFRAMES.map((frame) => frame.hour);
    expect(hours[0]).toBe(0);
    expect(hours[hours.length - 1]).toBe(24);
    for (let i = 1; i < hours.length; i += 1) {
      expect(hours[i] ?? 0).toBeGreaterThanOrEqual(hours[i - 1] ?? 0);
    }
    expect(DAY_KEYFRAMES[0]?.palette).toEqual(DAY_KEYFRAMES[DAY_KEYFRAMES.length - 1]?.palette);
  });

  it("the evening preset is the designed look of the square (LIGHTING)", () => {
    const evening = createPaletteAt(TIME_OF_DAY_PRESET_HOURS.evening);
    close(evening.sunColor, new Color(LIGHTING.sun.color));
    expect(evening.sunIntensity).toBeCloseTo(LIGHTING.sun.intensity);
    close(evening.fog, new Color(LIGHTING.fog.color));
    expect(evening.exposure).toBeCloseTo(LIGHTING.exposure);
    expect(evening.night).toBe(0);
  });

  it("night is dark and starry, day is bright and has no stars", () => {
    const night = createPaletteAt(TIME_OF_DAY_PRESET_HOURS.night);
    const day = createPaletteAt(TIME_OF_DAY_PRESET_HOURS.day);
    expect(night.stars).toBe(1);
    expect(night.night).toBe(1);
    expect(day.stars).toBe(0);
    expect(night.sunIntensity).toBeLessThan(day.sunIntensity);
    expect(night.skyZenith.getHSL({ h: 0, s: 0, l: 0 }).l).toBeLessThan(
      day.skyZenith.getHSL({ h: 0, s: 0, l: 0 }).l,
    );
    expect(night.glow).toBeGreaterThan(day.glow);
  });
});

describe("paletteAtHour", () => {
  it("wraps round midnight", () => {
    expect(wrapHour(25)).toBeCloseTo(1);
    expect(wrapHour(-1)).toBeCloseTo(23);
    const late = createPaletteAt(23.99);
    const early = createPaletteAt(0.01);
    close(late.skyZenith, early.skyZenith);
  });

  it("blends between two keyframes (half way lies between them)", () => {
    const a = createPaletteAt(15.5);
    const b = createPaletteAt(17.5);
    const mid = createPaletteAt(16.5);
    const lo = Math.min(a.sunIntensity, b.sunIntensity);
    const hi = Math.max(a.sunIntensity, b.sunIntensity);
    expect(mid.sunIntensity).toBeGreaterThanOrEqual(lo);
    expect(mid.sunIntensity).toBeLessThanOrEqual(hi);
    expect(mid.skySunElevationDeg).toBeLessThan(a.skySunElevationDeg);
    expect(mid.skySunElevationDeg).toBeGreaterThan(b.skySunElevationDeg);
  });
});

describe("hourForSetting", () => {
  it("reads the local clock for auto and the preset hour otherwise", () => {
    const date = new Date(2026, 10, 12, 21, 30, 0);
    expect(localHour(date)).toBeCloseTo(21.5);
    expect(hourForSetting("auto", date)).toBeCloseTo(21.5);
    expect(hourForSetting("morning", date)).toBe(TIME_OF_DAY_PRESET_HOURS.morning);
    expect(hourForSetting("night", date)).toBe(TIME_OF_DAY_PRESET_HOURS.night);
  });
});

describe("DayState", () => {
  it("blends to a new target over the blend time and then stops changing", () => {
    const state = createDayState(TIME_OF_DAY_PRESET_HOURS.day);
    const dayIntensity = state.live.sunIntensity;
    aimDayState(state, TIME_OF_DAY_PRESET_HOURS.night, false);
    expect(state.live.sunIntensity).toBeCloseTo(dayIntensity);
    expect(stepDayState(state, TIME_OF_DAY_TIMING.blendS / 2)).toBe(true);
    expect(state.live.sunIntensity).toBeLessThan(dayIntensity);
    stepDayState(state, TIME_OF_DAY_TIMING.blendS);
    expect(state.live.sunIntensity).toBeCloseTo(state.target.sunIntensity);
    expect(stepDayState(state, 1)).toBe(false);
  });

  it("jumps at once when asked (reduced motion), and ignores the same hour again", () => {
    const state = createDayState(TIME_OF_DAY_PRESET_HOURS.day);
    aimDayState(state, TIME_OF_DAY_PRESET_HOURS.night, true);
    expect(state.progress).toBe(1);
    expect(state.live.stars).toBe(1);
    const before = state.live.sunIntensity;
    aimDayState(state, TIME_OF_DAY_PRESET_HOURS.night, false);
    expect(state.progress).toBe(1);
    expect(state.live.sunIntensity).toBe(before);
  });
});
