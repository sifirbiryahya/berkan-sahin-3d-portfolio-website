import { degToRad, type Vec3 } from "@/lib/geometry";

import { GARDEN_DISTRICT } from "./districts/garden";
import { ROSE_COLORS } from "./flowers";
import type { RectObstacle } from "./world";

/**
 * The rose garden (stage 11): a low box hedge round four rose beds, a rose arch over the way in, a
 * stepping-stone cross path, a stone bird bath in the middle and sunflowers along the back. Stage
 * 12A moved it off the square into the middle of the garden district (docs/adr/0019), its way in
 * turned east, towards the gate from the square. Plain data; metres, degrees, sRGB hex. Items are
 * placed in the garden's own frame (x across, z towards the way in at +z); `gardenPoint` turns
 * such a point into world coordinates.
 */
export const GARDEN = {
  center: {
    x: (GARDEN_DISTRICT.bounds.minX + GARDEN_DISTRICT.bounds.maxX) / 2,
    z: (GARDEN_DISTRICT.bounds.minZ + GARDEN_DISTRICT.bounds.maxZ) / 2,
  },
  yawDeg: 90,
  /** Inside size of the hedged square (x across, z front to back). */
  width: 8,
  depth: 6,
} as const;

export const GARDEN_COLORS = {
  hedge: "#3f6f34",
  hedgeLight: "#5b8a43",
  soil: "#5a4030",
  stone: "#d6c8aa",
  stoneDark: "#b9aa8b",
  arch: "#d6cebf",
  leaf: "#3e7a33",
  leafLight: "#5f9a3a",
  stem: "#4f7d38",
  sunflower: "#f2c230",
  sunflowerHeart: "#6b4524",
} as const;

/** The box hedge round the garden, with a way in at the front middle. */
export const GARDEN_HEDGE = {
  height: 0.55,
  thickness: 0.45,
  /** Width of the way in (the arch stands over it). */
  gapWidth: 1.6,
  /** The hedge is cut into blocks this long (each a little uneven). */
  blockLength: 1,
  jitter: 0.06,
  /** Rounded edges (radius in metres, bevel segments) and how much the blocks overlap. */
  round: { radius: 0.12, segments: 2 },
  overlap: 0.04,
  seed: 13,
} as const;

/** The rose arch over the way in. */
export const ROSE_ARCH = {
  postSize: 0.12,
  height: 2.2,
  /** Rise of the curved top above the posts, and the number of pieces it is made of. */
  rise: 0.45,
  pieces: 6,
  depth: 0.35,
  /**
   * Climbing roses: clusters along the posts and the top, each a few leaves round its point
   * (`spread` metres) and blooms facing out of the arch, a little in front of it.
   */
  climbers: {
    perPost: 4,
    onTop: 5,
    spread: 0.2,
    leaves: 5,
    blooms: 2,
    bloomRadius: { min: 0.05, max: 0.065 },
    ahead: 0.12,
  },
  bloomColor: ROSE_COLORS.pink,
} as const;

/** One rose bed: a raised kerb of soil, rose bushes in rows. */
export const ROSE_BEDS = {
  width: 2.7,
  depth: 1.6,
  kerbHeight: 0.18,
  /** The beds stand this far from the middle cross path. */
  inset: 0.5,
  /** Bushes per bed (across x, along z). */
  rows: 2,
  perRow: 3,
  colors: [ROSE_COLORS.red, ROSE_COLORS.pink, ROSE_COLORS.white, ROSE_COLORS.yellow],
  /** The soil covers this share of the kerb; the bushes spread over this share of the bed. */
  soil: { x: 0.9, z: 0.86, thickness: 0.02 },
  bushSpread: { x: 0.8, z: 0.6 },
} as const;

/** The rose bushes of the beds (`roseBushParts`, config/flowers.ts): their size and seed. */
export const BED_ROSE = { scale: 1.15, seed: 29 } as const;

/** The stepping stones of the cross path. */
export const GARDEN_PATH = {
  stone: { width: 0.5, depth: 0.42, height: 0.05, jitter: 0.12 },
  step: 0.62,
  seed: 37,
} as const;

/** The bird bath in the middle. */
export const BIRD_BATH = {
  base: { radius: 0.3, height: 0.12 },
  pillar: { radius: 0.12, height: 0.7 },
  bowl: { radiusTop: 0.5, radiusBottom: 0.22, height: 0.18 },
  water: { radius: 0.42, color: "#7cc6d6", thickness: 0.01, below: 0.03 },
  segments: 10,
} as const;

/** Sunflowers along the back hedge, inside. */
export const SUNFLOWERS = {
  count: 6,
  height: { min: 1.4, max: 1.9 },
  stemRadius: 0.035,
  head: { radius: 0.2, thickness: 0.06, heart: 0.09, tiltDeg: 25 },
  leaf: { size: 0.18, heightShare: 0.45 },
  /** Gap to the back hedge, share of the garden width the row spans, mesh segments. */
  backGap: 0.1,
  rowShare: 0.85,
  segments: { stem: 5, head: 10 },
  /** The heart stands this share of the head's thickness in front of it. */
  heartAhead: 0.6,
  /** The dark disc behind the petals: this share of the heart's radius (the petals ring it). */
  discShare: 1.6,
  seed: 41,
} as const;

/**
 * Extra rose bushes round the plaza rim (by the benches and between the houses): one rose bush
 * prototype (`prototype`: its scale and stems), instanced and tinted per bush (`tints`).
 */
export const RIM_ROSES = {
  prototype: { scale: 1.8, stems: 8, seed: 61 },
  tints: [
    ROSE_COLORS.red,
    ROSE_COLORS.pink,
    ROSE_COLORS.white,
    ROSE_COLORS.crimson,
    ROSE_COLORS.blush,
  ],
  count: 10,
  rimOffset: -0.9,
  fromDeg: 20,
  toDeg: 340,
  angleJitter: 8,
  scale: [0.9, 1.25] as const,
  salt: 97,
} as const;

/** A point of the garden's frame in world coordinates (on the ground). */
export function gardenPoint(local: { x: number; z: number }): Vec3 {
  const yaw = degToRad(GARDEN.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: GARDEN.center.x + local.x * cos + local.z * sin,
    y: 0,
    z: GARDEN.center.z - local.x * sin + local.z * cos,
  };
}

/** Centres of the four beds in the garden's frame. */
export function roseBedCenters(): { x: number; z: number }[] {
  const dx = ROSE_BEDS.width / 2 + ROSE_BEDS.inset;
  const dz = ROSE_BEDS.depth / 2 + ROSE_BEDS.inset;
  return [
    { x: -dx, z: -dz },
    { x: dx, z: -dz },
    { x: -dx, z: dz },
    { x: dx, z: dz },
  ];
}

function rect(
  id: string,
  local: { x: number; z: number },
  width: number,
  depth: number,
): RectObstacle {
  return { kind: "rect", id, center: gardenPoint(local), yawDeg: GARDEN.yawDeg, width, depth };
}

/**
 * The garden's solid parts for the navigation grid: the hedge (front in two halves round the way
 * in), the beds and the bird bath. The paths between them stay walkable.
 */
export function gardenObstacles(): RectObstacle[] {
  const { width, depth } = GARDEN;
  const { thickness, gapWidth } = GARDEN_HEDGE;
  const halfW = width / 2 + thickness / 2;
  const halfD = depth / 2 + thickness / 2;
  const frontPiece = (width + thickness * 2 - gapWidth) / 2;
  const frontX = gapWidth / 2 + frontPiece / 2;
  const bath = BIRD_BATH.bowl.radiusTop * 2;
  return [
    rect("garden:hedge-back", { x: 0, z: -halfD }, width + thickness * 2, thickness),
    rect("garden:hedge-left", { x: -halfW, z: 0 }, thickness, depth),
    rect("garden:hedge-right", { x: halfW, z: 0 }, thickness, depth),
    rect("garden:hedge-front-left", { x: -frontX, z: halfD }, frontPiece, thickness),
    rect("garden:hedge-front-right", { x: frontX, z: halfD }, frontPiece, thickness),
    ...roseBedCenters().map((centre, index) =>
      rect(`garden:bed-${index}`, centre, ROSE_BEDS.width, ROSE_BEDS.depth),
    ),
    rect("garden:bird-bath", { x: 0, z: 0 }, bath, bath),
  ];
}
