/** Deterministic random numbers: the same seed always builds the same scene. */
export type Random = () => number;

const INCREMENT = 0x6d2b79f5;
const SHIFT_A = 15;
const SHIFT_B = 7;
const SHIFT_C = 14;
const MIX = 61;
const RANGE = 0x1_0000_0000;

/** mulberry32: a tiny 32-bit generator returning numbers in [0, 1). */
export function mulberry32(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + INCREMENT) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> SHIFT_A), t | 1);
    t ^= t + Math.imul(t ^ (t >>> SHIFT_B), t | MIX);
    return ((t ^ (t >>> SHIFT_C)) >>> 0) / RANGE;
  };
}

/** A random number in [min, max). */
export function between(random: Random, min: number, max: number): number {
  return min + (max - min) * random();
}

/** A random number in [-amount, amount). */
export function spread(random: Random, amount: number): number {
  return between(random, -amount, amount);
}
