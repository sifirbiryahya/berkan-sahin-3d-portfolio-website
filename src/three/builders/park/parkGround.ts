import { PARK_PADS, PARK_PATHS } from "@/config/park";
import type { GroundBox } from "@/config/districts";

import { block } from "../parts/style";
import { flatQuad } from "../garden/parts";
import type { ParkBatches } from "./batches";

const HALF = 1 / 2;

/** The paths of the park: grey strips over the lawn floor (the ring, the main path, the spurs). */
export function addPaths(batches: ParkBatches): void {
  for (const strip of PARK_PATHS.strips) {
    batches.flat.add(flatQuad(strip, PARK_PATHS.lift, PARK_PATHS.color));
  }
}

/** A low timber border round a pad: four boxes just outside its edge. */
function addBorder(batches: ParkBatches, box: GroundBox): void {
  const { border } = PARK_PADS;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const centerX = (box.minX + box.maxX) * HALF;
  const centerZ = (box.minZ + box.maxZ) * HALF;
  const y = border.height * HALF;
  for (const side of [-1, 1]) {
    batches.timber.add(
      block({
        size: { x: width + border.width * 2, y: border.height, z: border.width },
        at: { x: centerX, y, z: centerZ + side * (depth / 2 + border.width / 2) },
        surface: "timber",
        color: border.color,
        omit: ["ny"],
      }),
    );
    batches.timber.add(
      block({
        size: { x: border.width, y: border.height, z: depth },
        at: { x: centerX + side * (width / 2 + border.width / 2), y, z: centerZ },
        surface: "timber",
        color: border.color,
        omit: ["ny"],
      }),
    );
  }
}

/** The pads under the equipment: a coloured sheet each (rubber or sand) with a timber border. */
export function addPads(batches: ParkBatches): void {
  for (const pad of PARK_PADS.list) {
    batches.flat.add(flatQuad(pad.box, PARK_PADS.lift, pad.color));
    addBorder(batches, pad.box);
  }
}
