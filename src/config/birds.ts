import type { QualityTier } from "./quality";
import { COAST_X, FOUNTAIN } from "./world";

/**
 * Birds of the square (stage 11): gulls circling over the harbour and pigeons pecking round the
 * fountain that fly off when the character comes close. Plain data: metres, seconds, radians per
 * second, sRGB hex. Each flock is one instanced mesh; the wings flap in the vertex shader.
 */

export interface BirdShape {
  /** Body: length (z), width (x), height (y). */
  body: { length: number; width: number; height: number };
  /** Head: a small box at the front, raised. */
  head: { size: number; lift: number };
  /** Each wing: span (out along x from the body side), chord (front to back). */
  wing: { span: number; chord: number };
  colors: { body: string; wing: string; head: string; beak: string };
  beak: { length: number; size: number };
}

/** Shared proportions of the bird model. */
export const BIRD_BUILD = {
  /** Height of the body's underside above the ground (the legs are too small to model). */
  feetLiftM: 0.03,
  /** Wings and tail sit this share of the body height above its middle. */
  wingLift: 0.25,
  /** Wings and tail are thin slabs this thick. */
  slabM: 0.015,
  /** The tail is this share of the body width and length. */
  tail: { width: 0.8, length: 0.35 },
} as const;

export const GULL_SHAPE: BirdShape = {
  body: { length: 0.42, width: 0.12, height: 0.12 },
  head: { size: 0.1, lift: 0.05 },
  wing: { span: 0.5, chord: 0.17 },
  colors: { body: "#f4f2ec", wing: "#b9bec6", head: "#ffffff", beak: "#f2b632" },
  beak: { length: 0.07, size: 0.025 },
};

export const PIGEON_SHAPE: BirdShape = {
  body: { length: 0.26, width: 0.12, height: 0.12 },
  head: { size: 0.075, lift: 0.07 },
  wing: { span: 0.22, chord: 0.12 },
  colors: { body: "#8e939e", wing: "#6d727d", head: "#5b6b78", beak: "#3a3236" },
  beak: { length: 0.03, size: 0.018 },
};

/** Gulls: circles over the harbour water. */
export const GULLS = {
  count: { low: 2, medium: 3, high: 3 } satisfies Record<QualityTier, number>,
  /** Centre of the circles (east of the quay) and how the circles vary. */
  center: { x: COAST_X + 16, z: -4 },
  spreadM: 8,
  radiusM: [7, 13] as const,
  heightM: [8, 13] as const,
  /** Angular speed (radians per second) and the slow rise and fall. */
  turnRate: [0.18, 0.3] as const,
  bobM: 0.8,
  bobRate: 0.35,
  /** Bank (roll) into the turn, radians. */
  bank: 0.35,
  /** Wing flaps: speed (radians per second) and the share of the time spent gliding. */
  flapRate: 7,
  /** Flap strength 0..1 follows a slow wave: gulls glide most of the time. */
  flapWaveRate: 0.4,
  seed: 61,
} as const;

/** Pigeons: a flock on the cobbles round the fountain. */
export const PIGEONS = {
  count: { low: 3, medium: 6, high: 6 } satisfies Record<QualityTier, number>,
  /** They walk the ring between these distances from the fountain centre. */
  ringM: [FOUNTAIN.keepOutRadius + 0.8, FOUNTAIN.keepOutRadius + 3.5] as const,
  /** A pigeon takes off when the player comes this close. */
  scareM: 2.6,
  /** A flight: how long, how high it arcs, and how far round the ring it goes (radians). */
  flightS: 2.6,
  flightHeightM: 3.2,
  flightTurn: [0.8, 2] as const,
  /** On the ground: a few steps now and then (metres per second), and pecking. */
  stepSpeed: 0.35,
  stepEveryS: [1.5, 4] as const,
  stepM: [0.2, 0.7] as const,
  peckRate: 9,
  peckDeg: 35,
  flapRate: 16,
  seed: 71,
} as const;
