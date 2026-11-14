import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, DISTRICT_BUDGET, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The open-air gym on the beach, at the east end of the promenade, by the sea (stage 12D, docs/adr/
 * 0019): a rubber platform with stations to exercise on, palms on the sand, no fence (the beach is
 * open to the sea). One gate, on the promenade side. Its ground plan is `config/gym/`.
 */
const BOUNDS: GroundBox = { minX: -2, maxX: 28, minZ: 50, maxZ: 86 };
const GATE_WIDTH_M = 4;
const GATE_X = 13;
const ARRIVAL_X = 11;
/** Between the platform's south opening and the edge of the sand. */
const ARRIVAL_Z = 75;

export const GYM_DISTRICT: District = {
  id: "gym",
  label: "Açık Gym",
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
  // South of the platform, so the stations lie ahead of the camera (it looks north).
  arrival: { x: ARRIVAL_X, z: ARRIVAL_Z },
  overWater: false,
  // The beach: a sand floor with no fence.
  shell: { floor: { color: "#e8d39a", surface: "flat" }, fence: false },
  budget: DISTRICT_BUDGET,
};
