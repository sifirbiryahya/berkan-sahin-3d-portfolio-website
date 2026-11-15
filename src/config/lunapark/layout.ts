import { LUNAPARK_DISTRICT } from "../districts/lunapark";
import type { GroundBox } from "../districts/types";
import { CAROUSEL } from "./carousel";

/**
 * The fun fair's ground plan (stage 12F, docs/adr/0019): the entrance on the north gate, a main path
 * from the gate to the arrival with the carousel's apron half way, and the three rides (their own
 * files). World coordinates, metres (the camera looks north, -z; +x east; +z south), sRGB hex
 * colours. The south strip (z 100 to 124) and the east edge stay free for the coaster of stage 12G.
 */

export const LUNAPARK_BOUNDS: GroundBox = LUNAPARK_DISTRICT.bounds;

/** The gate's middle, on the north fence. */
export const LUNAPARK_GATE_X = -40;

/** Paths laid flat over the paving: their colour, and how high they lie over the floor. */
export const LUNAPARK_PATH = {
  color: "#e9d6a6",
  /** The path lies this far over the floor (a hair, so it never fights the paving). */
  heightM: 0.03,
  /** From the gate to the carousel's apron, and from the apron to the arrival and beyond. */
  runs: [
    { id: "entry", box: { minX: -42.4, maxX: -37.6, minZ: 50, maxZ: 71.5 } },
    { id: "arrival", box: { minX: -42.4, maxX: -37.6, minZ: 88.5, maxZ: 100 } },
  ] satisfies readonly { id: string; box: GroundBox }[],
} as const;

/** The paved disc round the carousel. */
export const LUNAPARK_APRON = {
  x: CAROUSEL.center.x,
  z: CAROUSEL.center.z,
  radiusM: CAROUSEL.apron.radiusM,
  segments: CAROUSEL.apron.segments,
  color: CAROUSEL.apron.color,
} as const;
