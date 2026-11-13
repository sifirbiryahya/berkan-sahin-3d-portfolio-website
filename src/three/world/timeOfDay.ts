import { Color, MathUtils } from "three";

import {
  DAY_KEYFRAMES,
  HOURS_PER_DAY,
  TIME_OF_DAY_PRESET_HOURS,
  TIME_OF_DAY_TIMING,
  type DayPalette,
  type TimeOfDaySetting,
} from "@/config/timeOfDay";

/**
 * Time of day, the pure part: a palette as live three.js values, the palette of any hour (blended
 * between the keyframes of `DAY_KEYFRAMES`) and the blend from one look to another. Nothing here
 * touches the scene; `TimeOfDayDriver` writes a `DayState` that the lights, sky, sea and night
 * effects read every frame.
 */

const COLOR_KEYS = [
  "sunColor",
  "hemiSky",
  "hemiGround",
  "skyHorizon",
  "skyMiddle",
  "skyZenith",
  "skySunColor",
  "skyHaloColor",
  "skyGlowColor",
  "fog",
  "seaDeep",
  "seaShallow",
  "seaReflect",
  "seaHorizon",
  "seaFoam",
  "scenery",
  "clouds",
] as const;

const NUMBER_KEYS = [
  "sunIntensity",
  "hemiIntensity",
  "skySunElevationDeg",
  "skySunStrength",
  "moon",
  "stars",
  "exposure",
  "glow",
  "night",
] as const;

type ColorKey = (typeof COLOR_KEYS)[number];
type NumberKey = (typeof NUMBER_KEYS)[number];

/** A palette as mutable three.js values (colours in the renderer's working colour space). */
export type LivePalette = Record<ColorKey, Color> & Record<NumberKey, number>;

/** The live form of a configured palette. */
export function livePalette(palette: DayPalette): LivePalette {
  const { sun, hemisphere, sky, skySun, sea } = palette;
  return {
    sunColor: new Color(sun.color),
    sunIntensity: sun.intensity,
    hemiSky: new Color(hemisphere.skyColor),
    hemiGround: new Color(hemisphere.groundColor),
    hemiIntensity: hemisphere.intensity,
    skyHorizon: new Color(sky.horizon),
    skyMiddle: new Color(sky.middle),
    skyZenith: new Color(sky.zenith),
    skySunElevationDeg: skySun.elevationDeg,
    skySunColor: new Color(skySun.color),
    skyHaloColor: new Color(skySun.haloColor),
    skyGlowColor: new Color(skySun.glowColor),
    skySunStrength: skySun.strength,
    moon: palette.moon,
    stars: palette.stars,
    fog: new Color(palette.fog),
    exposure: palette.exposure,
    seaDeep: new Color(sea.deep),
    seaShallow: new Color(sea.shallow),
    seaReflect: new Color(sea.reflect),
    seaHorizon: new Color(sea.horizon),
    seaFoam: new Color(sea.foam),
    scenery: new Color(palette.scenery),
    clouds: new Color(palette.clouds),
    glow: palette.glow,
    night: palette.night,
  };
}

/** `out` = `a` blended towards `b` by `t` (0..1). `out` may be `a` or `b`. */
export function blendPalettes(
  out: LivePalette,
  a: LivePalette,
  b: LivePalette,
  t: number,
): LivePalette {
  for (const key of COLOR_KEYS) out[key].copy(a[key]).lerp(b[key], t);
  for (const key of NUMBER_KEYS) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}

/** `out` = a copy of `from`. */
export function copyPalette(out: LivePalette, from: LivePalette): LivePalette {
  return blendPalettes(out, from, from, 0);
}

let keyframes: { hour: number; live: LivePalette }[] | null = null;

/** The keyframes in live form, built on first use. */
function liveKeyframes() {
  keyframes ??= DAY_KEYFRAMES.map((frame) => ({
    hour: frame.hour,
    live: livePalette(frame.palette),
  }));
  return keyframes;
}

/** An hour folded into 0 ≤ hour < 24. */
export function wrapHour(hour: number): number {
  return ((hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
}

/** Smooth step between keyframes (no visible kink when one blend hands over to the next). */
function ease(t: number): number {
  return MathUtils.smoothstep(t, 0, 1);
}

/** The palette of an hour of the day, written into `out`. */
export function paletteAtHour(hour: number, out: LivePalette): LivePalette {
  const frames = liveKeyframes();
  const h = wrapHour(hour);
  for (let i = 1; i < frames.length; i += 1) {
    const next = frames[i];
    const previous = frames[i - 1];
    if (next && previous && h <= next.hour) {
      const span = next.hour - previous.hour;
      const t = span > 0 ? (h - previous.hour) / span : 0;
      return blendPalettes(out, previous.live, next.live, ease(t));
    }
  }
  const last = frames[frames.length - 1];
  if (!last) throw new Error("DAY_KEYFRAMES is empty");
  return copyPalette(out, last.live);
}

/** A deep copy of a live palette (its own colour objects). */
export function clonePalette(palette: LivePalette): LivePalette {
  const out: LivePalette = { ...palette };
  for (const key of COLOR_KEYS) out[key] = palette[key].clone();
  return out;
}

/** A new live palette holding the look of `hour`. */
export function createPaletteAt(hour: number): LivePalette {
  const first = liveKeyframes()[0];
  if (!first) throw new Error("DAY_KEYFRAMES is empty");
  return paletteAtHour(hour, clonePalette(first.live));
}

const MINUTES_PER_HOUR = 60;
const SECONDS_PER_HOUR = 3600;

/** The hour of a local clock time, with minutes and seconds as fractions. */
export function localHour(date: Date): number {
  return (
    date.getHours() + date.getMinutes() / MINUTES_PER_HOUR + date.getSeconds() / SECONDS_PER_HOUR
  );
}

/** The hour a setting shows: the local clock for "auto", the preset's hour otherwise. */
export function hourForSetting(setting: TimeOfDaySetting, now: Date): number {
  return setting === "auto" ? localHour(now) : TIME_OF_DAY_PRESET_HOURS[setting];
}

/**
 * The time of day the square shows right now: `live` is read by the scene every frame. A new
 * target starts a blend from what is shown (`from`) to the target's palette.
 */
export interface DayState {
  live: LivePalette;
  from: LivePalette;
  target: LivePalette;
  /** Hour of the target, null before the first target. */
  targetHour: number | null;
  /** Progress of the blend towards the target, 0..1 (1: arrived). */
  progress: number;
}

export function createDayState(hour: number): DayState {
  return {
    live: createPaletteAt(hour),
    from: createPaletteAt(hour),
    target: createPaletteAt(hour),
    targetHour: hour,
    progress: 1,
  };
}

/**
 * Aim the state at an hour. `immediate` jumps there (reduced motion, the first look); otherwise a
 * blend starts from what is shown now. The same hour again changes nothing.
 */
export function aimDayState(state: DayState, hour: number, immediate: boolean): void {
  if (state.targetHour === hour) {
    // Reduced motion switched on while a blend runs: finish it at once.
    if (immediate && state.progress < 1) {
      copyPalette(state.live, state.target);
      state.progress = 1;
    }
    return;
  }
  state.targetHour = hour;
  paletteAtHour(hour, state.target);
  if (immediate) {
    copyPalette(state.live, state.target);
    state.progress = 1;
    return;
  }
  copyPalette(state.from, state.live);
  state.progress = 0;
}

/** Advance the blend by `dt` seconds. Returns true while something changed. */
export function stepDayState(state: DayState, dt: number): boolean {
  if (state.progress >= 1) return false;
  state.progress = Math.min(1, state.progress + dt / TIME_OF_DAY_TIMING.blendS);
  blendPalettes(state.live, state.from, state.target, ease(state.progress));
  return true;
}
