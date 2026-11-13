import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The open-air gym on the beach, at the east end of the promenade, by the sea. Reserved until
 * stage 12D (the beach itself is part of the ground from stage 12A on).
 */
const BOUNDS: GroundBox = { minX: -2, maxX: 28, minZ: 50, maxZ: 86 };
const GATE_WIDTH_M = 4;
const GATE_X = 13;

export const GYM_DISTRICT: District = {
  id: "gym",
  label: "Açık Gym",
  open: false,
  bounds: BOUNDS,
  gates: [
    {
      id: "north",
      side: "north",
      at: GATE_X,
      width: GATE_WIDTH_M,
      connector: gateConnector(
        BOUNDS,
        "north",
        GATE_X,
        GATE_WIDTH_M,
        PROMENADE_BOX.maxZ - CONNECTOR_OVERLAP_M,
      ),
    },
  ],
  arrival: { x: GATE_X, z: BOUNDS.minZ + 16 },
  overWater: false,
  shell: { floor: { color: "#e8d39a", surface: "flat" }, fence: false },
  budget: DISTRICT_BUDGET,
};
