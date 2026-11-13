import { PLAZA } from "../world";
import { CONNECTOR_OVERLAP_M } from "./shared";
import type { GroundBox } from "./types";

/**
 * The trunk paths of the expanding world (docs/adr/0019): the promenade south of the square, running
 * west to east past the park, the fun fair and the gym, and the path from the square down to it.
 * District gates add their own connectors (see each district). Metres; +z south.
 */
export const PROMENADE = {
  /** Middle line and width of the promenade. */
  z: 44,
  width: 6,
  /** It runs from the park's gate in the west to the beach in the east. */
  fromX: -108,
  toX: 26,
} as const;

/** The path from the south rim of the square down to the promenade. */
export const SOUTH_PATH = { x: 0, width: 5 } as const;

/** The promenade as a box. */
export const PROMENADE_BOX: GroundBox = {
  minX: PROMENADE.fromX,
  maxX: PROMENADE.toX,
  minZ: PROMENADE.z - PROMENADE.width / 2,
  maxZ: PROMENADE.z + PROMENADE.width / 2,
};

/** From just inside the square's rim (the strip starts on the cobbles) to the promenade. */
export const SOUTH_PATH_BOX: GroundBox = {
  minX: SOUTH_PATH.x - SOUTH_PATH.width / 2,
  maxX: SOUTH_PATH.x + SOUTH_PATH.width / 2,
  minZ: PLAZA.radius - CONNECTOR_OVERLAP_M,
  maxZ: PROMENADE_BOX.maxZ,
};

/** How the paths look: a strip of the cobble texture, tinted, lying just above the lawn. */
export const PATH_STYLE = {
  color: "#e3cfa2",
  /** Above the lawn and the plaza's own disc, below the door paths of the cobble inlay. */
  lift: 0.015,
} as const;

/** The paths that are walkable whichever districts are open. */
export const TRUNK_PATHS: readonly { id: string; box: GroundBox }[] = [
  { id: "path:south", box: SOUTH_PATH_BOX },
  { id: "path:promenade", box: PROMENADE_BOX },
];
