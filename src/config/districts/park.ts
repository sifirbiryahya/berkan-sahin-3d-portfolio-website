import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The park, south-west on the promenade: a playground park (stage 12C, docs/adr/0019) with swings,
 * a slide and tower, monkey bars, a seesaw and a sandbox. One gate, on the promenade side. Its
 * ground plan is `config/park/`.
 */
const BOUNDS: GroundBox = { minX: -128, maxX: -78, minZ: 50, maxZ: 92 };
const GATE_WIDTH_M = 4;
const GATE_X = -103;
/** The middle of the ring path's south side (config/park/layout.ts: z 79.6–82). */
const ARRIVAL_Z = 80.8;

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
  // On the south side of the ring path, so the equipment lies ahead of the camera (it looks north).
  arrival: { x: GATE_X, z: ARRIVAL_Z },
  overWater: false,
  // A lawn; the pads of rubber and sand under the equipment lie over it.
  shell: { floor: { color: "#93b85a", surface: "flat" }, fence: true },
  budget: DISTRICT_BUDGET,
};
