import { LUNAPARK_DISTRICT } from "../districts/lunapark";
import type { GroundBox } from "../districts/types";
import { LUNAPARK_PATH } from "./paths";

export { LUNAPARK_PATH };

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
