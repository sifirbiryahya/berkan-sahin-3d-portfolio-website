import { MOUNTAINS } from "@/config/scenery";

import { clamp01, smoothstep } from "@/three/geometry/math";
import { mulberry32 } from "@/three/geometry/rng";

/** The pure maths of the mountain ridges: seeded noise, ridge heights and the snow cover. */

const HASH_A = 73_856_093;
const HASH_B = 19_349_663;
const LACUNARITY = 2;
/** Each octave of a layer's noise is a different pattern. */
const OCTAVE_SEED_STEP = 101;

export interface RidgeShape {
  seed: number;
  /** Peaks per full length of the ridge (the first octave's frequency). */
  frequency: number;
  minHeight: number;
  maxHeight: number;
}

export interface NoiseSettings {
  octaves: number;
  persistence: number;
  /** 0..1: how much each octave is folded into sharp peaks (1 - |2n - 1|) instead of round hills. */
  ridge: number;
  /** The noise values between `low` and `high` are stretched to the whole height range. */
  low: number;
  high: number;
  /** Exponent over the stretched value: above 1 makes the peaks rarer and sharper. */
  sharpness: number;
}

export interface SnowSettings {
  /** Height (share of the layer's top) where the snow starts. */
  line: number;
  /** Share of the height over which it fades in. */
  soft: number;
  /** How much a flat slope (normal pointing up) lowers the effective snow line. */
  slopeBias: number;
}

/** A random number in [0, 1) that depends only on the seed and two integers. */
export function hash01(seed: number, a: number, b = 0): number {
  const state = (seed ^ Math.imul(a, HASH_A) ^ Math.imul(b, HASH_B)) >>> 0;
  return mulberry32(state)();
}

/** Smooth value noise in [0, 1): random values at the integers, blended with a smoothstep. */
export function valueNoise1D(seed: number, x: number): number {
  const cell = Math.floor(x);
  const fraction = x - cell;
  const blend = smoothstep(0, 1, fraction);
  const from = hash01(seed, cell);
  const to = hash01(seed, cell + 1);
  return from + (to - from) * blend;
}

/** Fractal noise in [0, 1]: `octaves` layers of value noise, each finer and weaker. */
export function fbm1D(seed: number, x: number, settings: NoiseSettings): number {
  let sum = 0;
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  for (let octave = 0; octave < settings.octaves; octave += 1) {
    const value = valueNoise1D(seed + octave * OCTAVE_SEED_STEP, x * frequency);
    const folded = 1 - Math.abs(2 * value - 1);
    sum += amplitude * (value + (folded - value) * settings.ridge);
    total += amplitude;
    amplitude *= settings.persistence;
    frequency *= LACUNARITY;
  }
  return total > 0 ? sum / total : 0;
}

/**
 * Height of a ridge at position `t` (0..1 along its length): fractal noise stretched over
 * `[minHeight, maxHeight]`, with sharp peaks and broad saddles. Always inside that range.
 */
export function ridgeHeight(
  ridge: RidgeShape,
  t: number,
  settings: NoiseSettings = MOUNTAINS.noise,
): number {
  const noise = fbm1D(ridge.seed, t * ridge.frequency, settings);
  const stretched = clamp01((noise - settings.low) / (settings.high - settings.low));
  return ridge.minHeight + (ridge.maxHeight - ridge.minHeight) * stretched ** settings.sharpness;
}

/**
 * How much snow covers a point, 0..1. `heightShare` is the height over the layer's top, `normalY`
 * the vertical part of the face normal: flat ground holds snow lower down than steep rock.
 */
export function snowAmount(heightShare: number, normalY: number, snow: SnowSettings): number {
  const effective = heightShare + snow.slopeBias * clamp01(normalY);
  return smoothstep(snow.line, snow.line + snow.soft, effective);
}

/** A reproducible number in [-1, 1) for a grid vertex (column, row) of one layer. */
export function vertexNoise(seed: number, column: number, row: number, channel: number): number {
  return hash01(seed + channel, column, row) * 2 - 1;
}
