import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The open-air gym on the beach, at the east end of the promenade, by the sea (stage 12D, docs/adr/
 * 0019): a rubber platform with stations to exercise on, palms on the sand, no fence (the beach is
 * open to the sea). One gate, on the promenade side. Its ground plan is `config/gym/`. Stage 16
 * stretched it south (`maxZ` was 86) for the machine hall behind the arrival.
 */
const BOUNDS: GroundBox = { minX: -2, maxX: 28, minZ: 50, maxZ: 104 };
const GATE_WIDTH_M = 4;
const GATE_X = 13;
const ARRIVAL_X = 11;
/** Between the platform's south opening and the edge of the sand. */
const ARRIVAL_Z = 75;

/**
 * The gym's own budget (stage 16, docs/plans/stage-16-gym.md): the Sketchfab machines join the
 * gym's material meshes (no draw call each), but their triangles outgrow the shared district
 * budget (`DISTRICT_BUDGET`), and each moving part of a station is a mesh of its own. Triangles per
 * quality tier; the scene's limits (`config/budget.ts`) are unchanged.
 */
export const GYM_BUDGET = {
  drawCalls: 30,
  triangles: { low: 40_000, medium: 100_000, high: 100_000 },
} as const;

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
  shell: { floor: { color: "#e8d39a", surface: "sand" }, fence: false },
  // The registry holds one cap: the desktop tiers' (the low tier's is in `GYM_BUDGET`).
  budget: { drawCalls: GYM_BUDGET.drawCalls, triangles: GYM_BUDGET.triangles.medium },
};
