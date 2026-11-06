import { smoothstep } from "./math";

/** Seeded 2D value noise: pure, fast (no closures), the same input always gives the same output. */

const HASH_X = 73_856_093;
const HASH_Z = 19_349_663;
const MIX_A = 0x2c1b3c6d;
const MIX_B = 0x297a2d39;
const SHIFT_A = 15;
const SHIFT_B = 12;
const RANGE = 0x1_0000_0000;
const LACUNARITY = 2;
/** Each octave is a different pattern. */
const OCTAVE_SEED_STEP = 131;

/** A number in [0, 1) that depends only on the seed and two integers. */
export function hash2(seed: number, ix: number, iz: number): number {
  let h = (seed ^ Math.imul(ix, HASH_X) ^ Math.imul(iz, HASH_Z)) >>> 0;
  h = Math.imul(h ^ (h >>> SHIFT_A), MIX_A);
  h = Math.imul(h ^ (h >>> SHIFT_B), MIX_B);
  h ^= h >>> SHIFT_A;
  return (h >>> 0) / RANGE;
}

/** Smooth value noise in [0, 1): random values on the integer grid, blended with a smoothstep. */
export function valueNoise2D(seed: number, x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const bx = smoothstep(0, 1, x - ix);
  const bz = smoothstep(0, 1, z - iz);
  const a = hash2(seed, ix, iz);
  const b = hash2(seed, ix + 1, iz);
  const c = hash2(seed, ix, iz + 1);
  const d = hash2(seed, ix + 1, iz + 1);
  const top = a + (b - a) * bx;
  const bottom = c + (d - c) * bx;
  return top + (bottom - top) * bz;
}

/** Fractal noise in [0, 1): `octaves` layers of value noise, each finer and weaker. */
export function fbm2D(
  seed: number,
  x: number,
  z: number,
  octaves: number,
  persistence: number,
): number {
  let sum = 0;
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += amplitude * valueNoise2D(seed + octave * OCTAVE_SEED_STEP, x * frequency, z * frequency);
    total += amplitude;
    amplitude *= persistence;
    frequency *= LACUNARITY;
  }
  return total > 0 ? sum / total : 0;
}
