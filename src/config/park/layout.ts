import { PARK_DISTRICT } from "../districts/park";
import type { GroundBox } from "../districts/types";

/**
 * The park's ground plan (stage 12C, docs/adr/0019): the main path from the north gate down to a
 * ring path, four spurs to the corners, and a pad under every group of equipment (red rubber under
 * the swings, sand under the tower and the slide, blue rubber under the monkey bars, green rubber
 * under the seesaw, sand round the sandbox). World coordinates, metres (the camera looks north,
 * -z; +x east, +z south), all inside the district's fence. The character arrives on the south side
 * of the ring, so the equipment lies ahead of the camera.
 */

export const PARK_BOUNDS: GroundBox = PARK_DISTRICT.bounds;

/** Pads and benches keep this far from the fence. */
export const PARK_EDGE_MARGIN_M = 1;

/** A strip of path. */
export interface ParkPathStrip extends GroundBox {
  id: string;
}

const GATE_X = PARK_DISTRICT.gates[0]?.at ?? (PARK_BOUNDS.minX + PARK_BOUNDS.maxX) / 2;

/** Width of the ring and the main path. */
const RING_WIDTH = 2.4;
const MAIN_WIDTH = 3;
const SPUR_WIDTH = 2.4;

/** The ring's outer box: round the monkey bars. */
const RING: GroundBox = { minX: -111, maxX: -95, minZ: 62, maxZ: 82 };

export const PARK_PATHS = {
  /** Colour of the paths (light grey concrete) and how far they lie over the lawn floor. */
  color: "#c9c6bd",
  edgeColor: "#a9a59a",
  lift: 0.03,
  strips: [
    {
      id: "main",
      minX: GATE_X - MAIN_WIDTH / 2,
      maxX: GATE_X + MAIN_WIDTH / 2,
      minZ: PARK_BOUNDS.minZ,
      maxZ: RING.minZ + RING_WIDTH,
    },
    { id: "ring-north", ...RING, maxZ: RING.minZ + RING_WIDTH },
    { id: "ring-south", ...RING, minZ: RING.maxZ - RING_WIDTH },
    { id: "ring-west", ...RING, maxX: RING.minX + RING_WIDTH },
    { id: "ring-east", ...RING, minX: RING.maxX - RING_WIDTH },
    {
      id: "spur-north-west",
      minX: -124,
      maxX: RING.minX,
      minZ: RING.minZ,
      maxZ: RING.minZ + SPUR_WIDTH,
    },
    {
      id: "spur-north-east",
      minX: RING.maxX,
      maxX: -82,
      minZ: RING.minZ,
      maxZ: RING.minZ + SPUR_WIDTH,
    },
    {
      id: "spur-south-west",
      minX: -124,
      maxX: RING.minX,
      minZ: RING.maxZ - SPUR_WIDTH,
      maxZ: RING.maxZ,
    },
    {
      id: "spur-south-east",
      minX: RING.maxX,
      maxX: -82,
      minZ: RING.maxZ - SPUR_WIDTH,
      maxZ: RING.maxZ,
    },
  ] satisfies readonly ParkPathStrip[],
} as const;

/** A pad under a group of equipment: a coloured sheet with a timber border. */
export interface ParkPad {
  id: string;
  box: GroundBox;
  color: string;
  /** Rubber flooring (laid in tiles), as opposed to sand. */
  rubber?: boolean;
}

/** The pads lie this far over the floor, and their border stands this tall and wide. */
export const PARK_PADS = {
  lift: 0.035,
  border: { height: 0.14, width: 0.16, color: "#5a3e25" },
  /**
   * The rubber pads (stage 15E') are laid in square tiles `tile` metres wide: each takes its own
   * shade (its colour times a factor from `shade`) and a dark seam `seam` metres wide lies between
   * the tiles (the colour times `seamShade`), so the pad reads as safety flooring, not a sheet.
   */
  rubber: { tile: 1, seam: 0.04, seamShade: 0.55, shade: { min: 0.86, max: 1.1 }, seed: 5 },
  list: [
    {
      id: "swings",
      box: { minX: -125, maxX: -113, minZ: 52.5, maxZ: 61.5 },
      color: "#5c2521",
      rubber: true,
    },
    {
      id: "tower",
      box: { minX: -94, maxX: -80.5, minZ: 51.8, maxZ: 61.8 },
      color: "#e6d29b",
    },
    {
      id: "bars",
      box: { minX: -108, maxX: -98, minZ: 68.4, maxZ: 75.6 },
      color: "#233b5c",
      rubber: true,
    },
    {
      id: "seesaw",
      box: { minX: -125, maxX: -113, minZ: 69.6, maxZ: 79.2 },
      color: "#2c4a35",
      rubber: true,
    },
    {
      id: "sandbox",
      box: { minX: -91.4, maxX: -81.6, minZ: 69.6, maxZ: 79.4 },
      color: "#e6d29b",
    },
  ] satisfies readonly ParkPad[],
} as const;

/** Where the equipment stands: which pad each item belongs to (the layout test checks it). */
export const PAD_OF_ITEM = {
  swing: "swings",
  slide: "tower",
  tower: "tower",
  bars: "bars",
  seesaw: "seesaw",
  springRider: "seesaw",
  sandbox: "sandbox",
} as const;
