import { GARDEN_BENCHES } from "@/config/garden";

import { instanceMatrix } from "@/three/geometry/instantiate";

import { benchParts } from "../createClutter";
import type { GardenBatches } from "./batches";

/** The garden's benches: the square's bench (`benchParts`), turned to face where each is set. */
export function addBenches(batches: GardenBatches): void {
  for (const bench of GARDEN_BENCHES) {
    const matrix = instanceMatrix({ x: bench.x, y: 0, z: bench.z }, bench.yawDeg);
    for (const part of benchParts()) batches.timber.add(part, matrix);
  }
}
