import { GYM_FLOODLIGHTS, GYM_PLATFORM, gymFloodlightSpots } from "@/config/gym";

import { block } from "../parts/style";
import type { GymBatches } from "./batches";

const HALF = 1 / 2;

/**
 * The four floodlight masts at the corners of the platform (stage 15F): a pole on the rail's corner
 * post, a dark housing on top and a glowing lens under the housing (the glass batch, so it shines
 * at night). Their pools of light on the floor are drawn by the gym's `light-pools` mesh.
 */
export function addFloodlights(batches: GymBatches): void {
  const { poleSizeM, poleHeightM, poleColor, housing, lens } = GYM_FLOODLIGHTS;
  const base = GYM_PLATFORM.lift;
  const topY = base + poleHeightM;
  for (const spot of gymFloodlightSpots()) {
    batches.flat.add(
      block({
        size: { x: poleSizeM, y: poleHeightM, z: poleSizeM },
        at: { x: spot.x, y: base + poleHeightM * HALF, z: spot.z },
        surface: null,
        color: poleColor,
        omit: ["ny"],
      }),
    );
    batches.flat.add(
      block({
        size: { x: housing.widthM, y: housing.heightM, z: housing.depthM },
        at: { x: spot.x, y: topY + housing.heightM * HALF, z: spot.z },
        surface: null,
        color: housing.color,
      }),
    );
    batches.glass.add(
      block({
        size: { x: lens.widthM, y: lens.heightM, z: lens.depthM },
        at: { x: spot.x, y: topY - lens.heightM * HALF, z: spot.z },
        surface: null,
        color: lens.color,
        omit: ["py"],
      }),
    );
  }
}
