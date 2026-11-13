import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The park, south-west on the promenade (stage 12C makes it a real playground park). Stage 12A
 * moves the square's playground corner into it. One gate, on the promenade side.
 */
const BOUNDS: GroundBox = { minX: -128, maxX: -78, minZ: 50, maxZ: 92 };
const GATE_WIDTH_M = 4;
const GATE_X = -103;

export const PARK_DISTRICT: District = {
  id: "park",
  label: "Park",
  open: true,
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
  // Behind the playground (it stands 12 m inside the gate), which then lies ahead of the camera.
  arrival: { x: GATE_X, z: BOUNDS.minZ + 22 },
  overWater: false,
  // A lawn: stage 12C lays rubber under the play equipment.
  shell: { floor: { color: "#93b85a", surface: "flat" }, fence: true },
  budget: DISTRICT_BUDGET,
};
