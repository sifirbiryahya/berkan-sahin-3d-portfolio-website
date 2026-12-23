import { LUNAPARK_DISTRICT } from "../districts/lunapark";
import type { GroundBox } from "../districts/types";
import { CAROUSEL } from "./carousel";

/**
 * The fun fair's ground plan (stage 18): the entrance on the north gate, a main path from the gate to
 * the arrival with the carousel's garden half way, the wheel and the ship in the west, the roller
 * coaster in the east and the fun house and the tent in front of it. World coordinates, metres (the
 * camera looks north, -z; +x east; +z south), sRGB hex colours. The bumper cars' arena is between the
 * wheel and the ship.
 */

export const LUNAPARK_BOUNDS: GroundBox = LUNAPARK_DISTRICT.bounds;

/** The gate's middle, on the north fence. */
export const LUNAPARK_GATE_X = -40;

/** Paths laid flat over the paving: their colour, and how high they lie over the floor. */
export const LUNAPARK_PATH = {
  color: "#e9d6a6",
  /** The path lies this far over the floor (a hair, so it never fights the paving). */
  heightM: 0.03,
  /** The kerb along a path's two long sides (none where paths meet): stones a little higher than it. */
  kerb: { widthM: 0.24, heightM: 0.09, color: "#8f8574" },
  /**
   * From the gate to the carousel's garden and from the garden to the arrival and beyond; west to
   * the wheel and the ship; east in front of the fun house and the tent. `kerb`: along x or z, the
   * way the path runs.
   */
  runs: [
    { id: "entry", along: "z", box: { minX: -42.4, maxX: -37.6, minZ: 50, maxZ: 73 } },
    { id: "arrival", along: "z", box: { minX: -42.4, maxX: -37.6, minZ: 95, maxZ: 119 } },
    { id: "wheel", along: "x", box: { minX: -65, maxX: -49, minZ: 71.2, maxZ: 74.2 } },
    { id: "wheel-in", along: "z", box: { minX: -60.2, maxX: -56.8, minZ: 67.8, maxZ: 71.2 } },
    { id: "ship", along: "x", box: { minX: -52, maxX: -42.4, minZ: 105.6, maxZ: 108.4 } },
    { id: "east", along: "x", box: { minX: -37.6, maxX: -10, minZ: 113.6, maxZ: 117 } },
  ] satisfies readonly { id: string; along: "x" | "z"; box: GroundBox }[],
} as const;

/** The paved disc round the carousel's garden. */
export const LUNAPARK_APRON = {
  x: CAROUSEL.center.x,
  z: CAROUSEL.center.z,
  radiusM: CAROUSEL.apron.radiusM,
  segments: CAROUSEL.apron.segments,
  color: CAROUSEL.apron.color,
} as const;
