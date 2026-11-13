import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/** The fun fair, south of the promenade between the park and the gym. Reserved until stage 12F. */
const BOUNDS: GroundBox = { minX: -72, maxX: -8, minZ: 50, maxZ: 124 };
const GATE_WIDTH_M = 6;
const GATE_X = -40;

export const LUNAPARK_DISTRICT: District = {
  id: "lunapark",
  label: "Lunapark",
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
  arrival: { x: GATE_X, z: BOUNDS.minZ + 20 },
  overWater: false,
  shell: { floor: { color: "#d9c9a3", surface: "paving" }, fence: true },
  budget: DISTRICT_BUDGET,
};
