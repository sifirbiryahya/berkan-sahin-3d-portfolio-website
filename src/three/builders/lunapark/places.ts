import { FAIR_PLACES, FAIR_STAND_IN_TENT, type FairPlace } from "@/config/lunapark/places";
import { GROUND_Y } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { paint, prepare } from "@/three/geometry/attributes";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { coneGeometry, cylinderGeometry, place as placeGeometry } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import type { LunaparkBatches } from "./batches";
import { addFairModel } from "./fairModels";
import { turnedBox } from "./parts";

const HALF = 1 / 2;

/** What stands in for a placed model: a box of its footprint, or a round tent with a pointed roof. */
function addStandIn(batches: LunaparkBatches, item: FairPlace): void {
  const { x, z, footprint, heightM, standIn } = item;
  if (standIn.shape === "box") {
    batches.flat.add(
      turnedBox(
        { x: footprint.width, y: heightM, z: footprint.depth },
        { x, y: GROUND_Y + heightM * HALF, z },
        { x: 0, y: degToRad(item.yawDeg), z: 0 },
        standIn.color,
      ),
    );
    return;
  }
  const { sides, wallShare, roofColor } = FAIR_STAND_IN_TENT;
  const radius = Math.min(footprint.width, footprint.depth) * HALF;
  const wallM = heightM * wallShare;
  const walls = cylinderGeometry(radius, radius, wallM, sides);
  placeGeometry(walls, { position: { x, y: GROUND_Y, z } });
  batches.flat.add(paint(walls, standIn.color));
  const roof = prepare(coneGeometry(radius, heightM - wallM, sides));
  placeGeometry(roof, { position: { x, y: GROUND_Y + wallM, z } });
  batches.flat.add(paint(roof, roofColor));
}

/** The tent, the fun house, the booths, stalls, carts and games of `FAIR_PLACES`. */
export function addPlaces(batches: LunaparkBatches, models?: ModelSet): void {
  for (const item of FAIR_PLACES) {
    const at = { x: item.x, y: GROUND_Y, z: item.z };
    const matrix = instanceMatrix(at, item.yawDeg, item.scale);
    if (!addFairModel(batches, models, item.model, matrix)) addStandIn(batches, item);
  }
}
