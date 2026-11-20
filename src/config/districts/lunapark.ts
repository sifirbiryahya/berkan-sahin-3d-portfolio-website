import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The fun fair, south of the promenade between the park and the gym (stage 12F, docs/adr/0019 and
 * 0020): a fenced, paved area with an entrance arch on its north gate, a ticket booth, light
 * strings, a ferris wheel, a carousel and a swinging ship. Its ground plan is `config/lunapark/`.
 * The south strip (z 100 to 124) and the east edge are kept free for stage 12G.
 */
const BOUNDS: GroundBox = { minX: -72, maxX: -8, minZ: 50, maxZ: 124 };
const GATE_WIDTH_M = 6;
const GATE_X = -40;
/** 4 m south of where it was first put (z 96): the camera then shows the wheel's top at 1440 x 900. */
const ARRIVAL_Z = 100;

export const LUNAPARK_DISTRICT: District = {
  id: "lunapark",
  label: "Lunapark",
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
  // South of the carousel, so the rides lie ahead of the camera (it looks north).
  arrival: { x: GATE_X, z: ARRIVAL_Z },
  overWater: false,
  shell: { floor: { color: "#d9c9a3", surface: "paving" }, fence: true },
  budget: DISTRICT_BUDGET,
};
