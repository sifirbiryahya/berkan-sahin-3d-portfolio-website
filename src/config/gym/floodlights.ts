import { PALETTE } from "../palette";
import { GYM_HALL } from "./hall";
import { GYM_COLORS, GYM_PLATFORM } from "./layout";

/**
 * The gym's four floodlight masts (stage 15F): one at each corner of the rubber platform, standing
 * on the rail's corner post (so they need no obstacle of their own: the rail already is one). Each
 * has a dark housing on top and a glowing lens under it (the glass batch, so it shines at night and
 * blooms on the high tier); its pool of light on the floor is `NIGHT_POOLS.gym`. World
 * coordinates, metres, sRGB hex colours.
 */
export const GYM_FLOODLIGHTS = {
  poleSizeM: 0.14,
  poleHeightM: 4.4,
  poleColor: GYM_COLORS.black,
  /** The housing on top of the pole (across x, height, along z) and the lens under it. */
  housing: { widthM: 0.8, heightM: 0.28, depthM: 0.4, color: GYM_COLORS.gunmetal },
  lens: { widthM: 0.6, heightM: 0.06, depthM: 0.3, color: PALETTE.warmWhite },
  /** Built on every quality tier: they are the gym's light at night. */
  essential: true,
  /** The navigation footprint of a mast of the machine hall (no rail stands under those). */
  solid: { radius: 0.2 },
  /** The hall's masts stand this far in from the corners of its rubber. */
  hallInsetM: 0.25,
} as const;

export interface GymFloodlightSpot {
  id: string;
  x: number;
  z: number;
}

/** The corners of the platform's rubber, where the masts stand. */
export function gymFloodlightSpots(): GymFloodlightSpot[] {
  const { minX, maxX, minZ, maxZ } = GYM_PLATFORM.box;
  return [
    { id: "nw", x: minX, z: minZ },
    { id: "ne", x: maxX, z: minZ },
    { id: "sw", x: minX, z: maxZ },
    { id: "se", x: maxX, z: maxZ },
  ];
}

/**
 * The masts of the machine hall (stage 16G): on the corners of its rubber that the awning's bulbs do
 * not light (the north-west one is under the awning).
 */
export function hallFloodlightSpots(): GymFloodlightSpot[] {
  const { box } = GYM_HALL;
  const inset = GYM_FLOODLIGHTS.hallInsetM;
  const east = box.maxX - inset;
  const south = box.maxZ - inset;
  return [
    { id: "hall-ne", x: east, z: box.minZ + inset },
    { id: "hall-sw", x: box.minX + inset, z: south },
    { id: "hall-se", x: east, z: south },
  ];
}
