import { COAST_X } from "../world";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The long pier out into the sea from the beach, a small boat at its end. Reserved until stage 12E.
 */
const BOUNDS: GroundBox = { minX: COAST_X - 4, maxX: COAST_X + 38, minZ: 66, maxZ: 72 };
const GATE_WIDTH_M = 3;
const GATE_Z = 69;

export const PIER_DISTRICT: District = {
  id: "pier",
  label: "İskele",
  open: false,
  bounds: BOUNDS,
  gates: [
    {
      id: "west",
      side: "west",
      at: GATE_Z,
      width: GATE_WIDTH_M,
      // From the gym's sand, a few metres inland.
      connector: gateConnector(
        BOUNDS,
        "west",
        GATE_Z,
        GATE_WIDTH_M,
        BOUNDS.minX - CONNECTOR_OVERLAP_M * 2,
      ),
    },
  ],
  arrival: { x: BOUNDS.minX + 6, z: GATE_Z },
  overWater: true,
  shell: { floor: { color: "#b58e63", surface: "flat" }, fence: false },
  budget: DISTRICT_BUDGET,
};
