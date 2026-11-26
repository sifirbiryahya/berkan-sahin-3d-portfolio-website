import type { Matrix4 } from "three";

import { COASTER_LAYOUT, COASTER_STAND_IN, COASTER_WALK } from "@/config/lunapark/coaster";
import { DISTRICT_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";

import { instanceMatrix } from "@/three/geometry/instantiate";
import { placementMatrix } from "@/three/geometry/shapes";
import type { ModelSet } from "@/three/models/modelSet";

import { addModel } from "../parts/districtModels";
import type { LunaparkBatches } from "./batches";
import { beam } from "./parts";

const HALF = 1 / 2;

/**
 * The standing roller coaster (`config/lunapark/coaster.ts`): the steel track pieces of the Coaster Kit laid
 * along the layout's walk, with a support under every piece's start and the middle of every corner,
 * stretched to the track's height. It is static, on the standing metal mesh: no train, nobody rides it.
 */
export function addCoaster(batches: LunaparkBatches, models?: ModelSet): void {
  const ids = DISTRICT_MODELS.lunaparkCoaster;
  const { support } = COASTER_LAYOUT;
  const supportReady = models?.has(ids.support) === true;
  for (const placement of COASTER_WALK.placements) {
    if (models?.has(placement.model)) {
      addModel(
        batches.metal,
        models,
        placement.model,
        instanceMatrix(
          { x: placement.x, y: GROUND_Y + placement.y, z: placement.z },
          placement.yawDeg,
        ),
      );
    } else {
      // The stand-in beam runs from the start to the end of the step, half its width over the underside.
      const lift = GROUND_Y + COASTER_STAND_IN.trackM * HALF;
      batches.metal.add(
        beam(
          { x: placement.from.x, y: lift + placement.from.y, z: placement.from.z },
          { x: placement.to.x, y: lift + placement.to.y, z: placement.to.z },
          COASTER_STAND_IN.trackM,
          COASTER_STAND_IN.color,
        ),
      );
    }
  }
  for (const stand of COASTER_WALK.supports) {
    const height = stand.trackY + support.sinkIntoTrackM;
    if (supportReady && models) {
      // The kit's support is `bakedHeightM` tall: stretch it so its top reaches the track.
      const matrix: Matrix4 = placementMatrix({
        position: { x: stand.x, y: GROUND_Y, z: stand.z },
        scale: { x: support.widthScale, y: height / support.bakedHeightM, z: support.widthScale },
      });
      addModel(batches.metal, models, ids.support, matrix);
    } else {
      batches.metal.add(
        beam(
          { x: stand.x, y: GROUND_Y, z: stand.z },
          { x: stand.x, y: GROUND_Y + height, z: stand.z },
          COASTER_STAND_IN.supportM,
          COASTER_STAND_IN.color,
        ),
      );
    }
  }
}
