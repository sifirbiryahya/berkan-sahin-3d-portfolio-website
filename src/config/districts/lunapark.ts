import { CAROUSEL } from "../lunapark/carousel";
import { LUNAPARK_PATH, lunaparkKerbBoxes } from "../lunapark/paths";
import { PROMENADE_BOX } from "./paths";
import { CONNECTOR_OVERLAP_M, gateConnector } from "./shared";
import type { District, GroundBox } from "./types";

/**
 * The fun fair, south of the promenade between the park and the gym (stages 12F and 18, docs/adr/0019,
 * 0020 and 0024): a fenced, paved area with an entrance arch on its north gate, a ferris wheel, a
 * carousel in its garden, a swinging ship, a roller coaster, a tent, a fun house, stalls and carts.
 * Its ground plan is `config/lunapark/`.
 */
const BOUNDS: GroundBox = { minX: -72, maxX: -8, minZ: 50, maxZ: 124 };
const GATE_WIDTH_M = 6;
const GATE_X = -40;
/** Far enough south for the camera to show the carousel's garden, the wheel and the roller coaster at once. */
const ARRIVAL_Z = 112;
/**
 * The fun fair's own share of the scene (stage 18): it is the one district made of large models. The
 * limit is of its full version (medium and high tiers); the low tier's is `LUNAPARK_LOW_TRIANGLES`.
 * The whole view still keeps to `BUDGET` (`scripts/measure-scene-budget.mjs`).
 */
const LUNAPARK_BUDGET: District["budget"] = { drawCalls: 25, triangles: 170_000 };
export const LUNAPARK_LOW_TRIANGLES = 60_000;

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
  shell: {
    floor: {
      color: "#d9c9a3",
      surface: "paving",
      // The paths and the paved disc round the carousel's garden: stone like the floor, darker.
      patches: {
        color: LUNAPARK_PATH.color,
        liftM: LUNAPARK_PATH.heightM,
        boxes: LUNAPARK_PATH.runs.map((run) => run.box),
        discs: [{ ...CAROUSEL.center, ...CAROUSEL.apron }],
        kerbs: {
          color: LUNAPARK_PATH.kerb.color,
          heightM: LUNAPARK_PATH.kerb.heightM,
          boxes: lunaparkKerbBoxes(),
        },
      },
    },
    fence: true,
  },
  budget: LUNAPARK_BUDGET,
};
