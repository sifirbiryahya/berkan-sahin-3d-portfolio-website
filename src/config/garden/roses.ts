import { EAST_GATE_Z, SOUTH_GATE_X } from "../districts/garden";
import { ROSE_COLORS } from "../flowers";

/**
 * The rose garden in the middle of the botanical garden (the square's rose garden of stage 11,
 * moved here in stage 12A): four rose beds round a stone bird bath, with a low box hedge at the
 * corners of each bed. Plain data; metres, sRGB hex. Everything is in world coordinates, centred
 * on the crossing of the two main paths.
 */

/** The crossing of the two main paths, where the rose garden is. */
export const GARDEN_HUB = { x: SOUTH_GATE_X, z: EAST_GATE_Z } as const;

/** One rose bed: a raised kerb of stone, soil, rose bushes in rows. */
export const ROSE_BEDS = {
  width: 2.7,
  depth: 1.6,
  kerbHeight: 0.18,
  /** The beds stand this far from the middle of the crossing (the gap between them is twice this). */
  inset: 1.8,
  /** Bushes per bed (across x, along z). */
  rows: 2,
  perRow: 2,
  /** Saturated, so the beds read as red, oxblood, white and yellow from the camera. */
  colors: ["#d4122e", "#7a1020", "#fff6e6", "#ffc61a"],
  /** The soil covers this share of the kerb; the bushes spread over this share of the bed. */
  soil: { x: 0.9, z: 0.86, thickness: 0.02 },
  bushSpread: { x: 0.8, z: 0.6 },
  stone: "#d6c8aa",
  soilColor: "#5a4030",
  seed: 29,
} as const;

/** A clipped box hedge at each corner of a bed: a block with a bevelled top. */
export const ROSE_HEDGE = {
  size: 0.5,
  height: 0.5,
  /** The bevel on top: how far it is drawn in on every side, and its height. */
  bevel: { inset: 0.12, height: 0.1 },
  colors: ["#3f6f34", "#5b8a43"],
} as const;

/** The rose bushes of the beds (`roseBushParts`, config/flowers.ts): their size. */
export const BED_ROSE = { scale: 1.6 } as const;

/** The stone bird bath in the middle. */
export const BIRD_BATH = {
  base: { radius: 0.3, height: 0.12 },
  pillar: { radius: 0.12, height: 0.7 },
  bowl: { radiusTop: 0.5, radiusBottom: 0.22, height: 0.18 },
  /** The water is a thin disc on the top of the (solid) bowl, inside its rim. */
  water: { radius: 0.42, color: "#7cc6d6", thickness: 0.012, lift: 0.002 },
  stone: "#d6c8aa",
  segments: 10,
} as const;

/**
 * Extra rose bushes round the plaza rim (by the benches and between the houses): one rose bush
 * prototype (`prototype`: its scale and stems), instanced and tinted per bush (`tints`).
 */
export const RIM_ROSES = {
  prototype: { scale: 1.8, stems: 8, seed: 61 },
  tints: [
    ROSE_COLORS.red,
    ROSE_COLORS.scarlet,
    ROSE_COLORS.white,
    ROSE_COLORS.crimson,
    ROSE_COLORS.cream,
  ],
  count: 10,
  rimOffset: -0.9,
  fromDeg: 20,
  toDeg: 340,
  angleJitter: 8,
  scale: [0.9, 1.25] as const,
  salt: 97,
} as const;

/** Centres of the four beds, in world coordinates. */
export function roseBedCenters(): { x: number; z: number }[] {
  const dx = ROSE_BEDS.width / 2 + ROSE_BEDS.inset;
  const dz = ROSE_BEDS.depth / 2 + ROSE_BEDS.inset;
  const { x, z } = GARDEN_HUB;
  return [
    { x: x - dx, z: z - dz },
    { x: x + dx, z: z - dz },
    { x: x - dx, z: z + dz },
    { x: x + dx, z: z + dz },
  ];
}
