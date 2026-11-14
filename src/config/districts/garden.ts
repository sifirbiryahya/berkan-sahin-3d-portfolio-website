import { PLAZA } from "../world";
import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The garden district, west of the square: a botanical garden (stage 12B; its layout is
 * `config/garden`). Two gates: east, towards the square, and south, down to the promenade.
 */
const BOUNDS: GroundBox = { minX: -92, maxX: -42, minZ: -24, maxZ: 20 };

/** z of the east gate (the path from the square), x of the south gate (the path to the promenade). */
export const EAST_GATE_Z = -1;
export const SOUTH_GATE_X = -67;
const GATE_WIDTH_M = 4;
/** z of the arrival point: on the south path, just north of the rose arch (`ROSE_ARCH`). */
const ARRIVAL_Z = 10;

/**
 * The garden holds more than the other districts (flower beds, a pond, a pergola): its build may
 * cost 15 000 triangles more. The scene seen from the garden still stays under the scene's limit
 * (docs/adr/0019, 12B addendum).
 */
const GARDEN_BUDGET: District["budget"] = { drawCalls: 25, triangles: 45_000 };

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
  // North of the rose arch over the south path, which then stands in front of the camera and the
  // garden lies ahead of it.
  arrival: { x: SOUTH_GATE_X, z: ARRIVAL_Z },
  overWater: false,
  // The land's own colours (white: no tint), so the floor does not show against the terrain.
  shell: { floor: { color: "#ffffff", surface: "land" }, fence: true },
  budget: GARDEN_BUDGET,
};
