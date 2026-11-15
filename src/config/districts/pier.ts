import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The pier out into the sea from the gym's beach, a motor boat moored at its head (stage 12E, docs/
 * adr/0019 and 0020). The deck starts at the gym's east edge (the gate's posts stand on the sand,
 * `x` 28) and runs out over the water; the head at its end is wider. The district stands over the
 * sea: its shell draws no floor (the deck is the floor) and no fence. Its ground plan is
 * `config/pier/`.
 */
const BOUNDS: GroundBox = { minX: 28, maxX: 68, minZ: 65, maxZ: 73 };
const GATE_WIDTH_M = 3;
const GATE_Z = 69;
/**
 * On the deck, a little short of the head: the boat is in view ahead and to the right, also on a
 * narrow phone screen with the closer camera (stage 12F; at x 52 it was cut by the screen edge).
 */
const ARRIVAL_X = 56;

export const PIER_DISTRICT: District = {
  id: "pier",
  label: "İskele",
  open: true,
  bounds: BOUNDS,
  gates: [
    {
      id: "west",
      side: "west",
      at: GATE_Z,
      width: GATE_WIDTH_M,
      // From the gym's boardwalk, a few metres inland.
      connector: gateConnector(
        BOUNDS,
        "west",
        GATE_Z,
        GATE_WIDTH_M,
        BOUNDS.minX - CONNECTOR_OVERLAP_M * 2,
      ),
    },
  ],
  arrival: { x: ARRIVAL_X, z: GATE_Z },
  overWater: true,
  // The color is the deck's planks; a district over water gets no floor drawn (the deck is the floor).
  shell: { floor: { color: "#b58e63", surface: "flat" }, fence: false },
  budget: DISTRICT_BUDGET,
};
