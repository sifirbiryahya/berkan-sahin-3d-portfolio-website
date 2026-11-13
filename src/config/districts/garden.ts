import { PLAZA } from "../world";
import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The garden district, west of the square (stage 12B fills it with a botanical garden). Stage 12A
 * moves the square's rose garden into it. Two gates: east, towards the square, and south, down to
 * the promenade.
 */
const BOUNDS: GroundBox = { minX: -92, maxX: -42, minZ: -24, maxZ: 20 };

/** z of the east gate (the path from the square), x of the south gate (the path to the promenade). */
const EAST_GATE_Z = -1;
const SOUTH_GATE_X = -67;
const GATE_WIDTH_M = 4;

export const GARDEN_DISTRICT: District = {
  id: "garden",
  label: "Bahçe",
  open: true,
  bounds: BOUNDS,
  gates: [
    {
      id: "east",
      side: "east",
      at: EAST_GATE_Z,
      width: GATE_WIDTH_M,
      // Into the cobbles a little, so the path starts on the square.
      connector: gateConnector(
        BOUNDS,
        "east",
        EAST_GATE_Z,
        GATE_WIDTH_M,
        -(PLAZA.radius - CONNECTOR_OVERLAP_M),
      ),
    },
    {
      id: "south",
      side: "south",
      at: SOUTH_GATE_X,
      width: GATE_WIDTH_M,
      connector: gateConnector(
        BOUNDS,
        "south",
        SOUTH_GATE_X,
        GATE_WIDTH_M,
        PROMENADE_BOX.minZ + CONNECTOR_OVERLAP_M,
      ),
    },
  ],
  // South of the rose garden in the middle, which then lies ahead of the camera.
  arrival: { x: SOUTH_GATE_X, z: 9 },
  overWater: false,
  shell: { floor: { color: "#8fb552", surface: "flat" }, fence: true },
  budget: DISTRICT_BUDGET,
};
