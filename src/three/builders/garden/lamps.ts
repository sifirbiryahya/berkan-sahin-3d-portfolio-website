import { GARDEN_LAMPS } from "@/config/garden";

import { instanceMatrix } from "@/three/geometry/instantiate";

import { addLampPost } from "../parts/lampPost";
import type { GardenBatches } from "./batches";

/** The lamp posts beside the paths. The garden has no metal mesh: the posts join the flat one. */
export function addLamps({ flat, glass }: GardenBatches): void {
  for (const lamp of GARDEN_LAMPS) {
    addLampPost({ flat, metal: flat, glass }, instanceMatrix({ x: lamp.x, y: 0, z: lamp.z }));
  }
}
