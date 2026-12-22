import type { GroundBox } from "../districts/types";
import { PALETTE } from "../palette";
import { GYM_COLORS, GYM_PLATFORM } from "./layout";

/**
 * The machine hall (stage 16C, docs/plans/stage-16-gym.md): a second rubber floor south of the
 * arrival, where the Sketchfab machines stand in three rows (`machines.ts`), and an awning along
 * its west side over the lockers and the spare machines: steel posts and a dark navy canvas roof
 * with warm bulbs under it (the glass batch, so they shine at night).
 *
 * The awning runs along the west wall, not over the rows: the follow camera looks north from
 * behind and above the character, so a roof over a station would hide whoever uses it, and a roof
 * across the hall's north edge would hide the character at the arrival. World coordinates, metres.
 */

/**
 * The hall's rubber floor: the platform's tiles and line, without zones, in a lighter grey (the
 * machines are black, charcoal and navy: on the platform's dark rubber they disappeared).
 */
export const GYM_HALL = {
  box: { minX: 0, maxX: 20, minZ: 78, maxZ: 100 } satisfies GroundBox,
  lift: GYM_PLATFORM.lift,
  color: GYM_COLORS.hallFloor,
  tiles: {
    ...GYM_PLATFORM.tiles,
    seed: 57,
    zones: [],
    gapColor: GYM_COLORS.hallGap,
    shades: [GYM_COLORS.hallFloor, "#777b7e", "#686c6f", "#73777a"] as readonly string[],
  },
  line: { ...GYM_PLATFORM.line, color: PALETTE.safety },
} as const;

/** The awning over the west strip of the hall. */
export const GYM_AWNING = {
  /** The posts stand on these two lines (x) at `posts` even steps from `fromZ` to `toZ`. */
  westX: 0.15,
  eastX: 3.45,
  fromZ: 79.4,
  toZ: 96.4,
  posts: 5,
  postSizeM: 0.12,
  postColor: PALETTE.charcoal,
  /** The canvas: its height at the east (front) edge and how much higher it is at the west wall. */
  roof: {
    frontY: 3.1,
    riseM: 0.3,
    thicknessM: 0.05,
    /** It reaches this far past the posts on every side. */
    overhangM: 0.3,
    color: PALETTE.navy,
    /** A strip of canvas hanging along the front edge. */
    valance: { heightM: 0.32, thicknessM: 0.03 },
  },
  /** Warm bulbs under the canvas, one between each pair of posts, on the middle line. */
  bulbs: { x: 1.8, dropM: 0.22, radiusM: 0.07, color: PALETTE.warmWhite },
  /** The posts' navigation footprint. */
  solid: { radius: 0.15 },
} as const;

/** The posts of the awning, both lines, south to north. */
export function awningPosts(): { id: string; x: number; z: number }[] {
  const { westX, eastX, fromZ, toZ, posts } = GYM_AWNING;
  const step = (toZ - fromZ) / (posts - 1);
  return [westX, eastX].flatMap((x, line) =>
    Array.from({ length: posts }, (_, index) => ({
      id: `${line === 0 ? "w" : "e"}${index + 1}`,
      x,
      z: fromZ + index * step,
    })),
  );
}

/** The bulbs under the awning: between each pair of posts along it. */
export function awningBulbs(): { x: number; y: number; z: number }[] {
  const { fromZ, toZ, posts, roof, bulbs } = GYM_AWNING;
  const step = (toZ - fromZ) / (posts - 1);
  return Array.from({ length: posts - 1 }, (_, index) => ({
    x: bulbs.x,
    y: roof.frontY - bulbs.dropM,
    z: fromZ + (index + 1 / 2) * step,
  }));
}
