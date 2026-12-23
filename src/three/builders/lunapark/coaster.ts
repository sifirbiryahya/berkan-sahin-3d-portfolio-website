import { Matrix4, Vector3 } from "three";

import { COASTER, COASTER_LINE } from "@/config/lunapark/coaster";
import { FAIR_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";
import type { Vec3 } from "@/lib/geometry";

import type { ModelSet } from "@/three/models/modelSet";

import type { LunaparkBatches } from "./batches";
import { addFairModel } from "./fairModels";
import { beam } from "./parts";

const along = new Vector3();
const up = new Vector3();
const aside = new Vector3();

/** The two rails' places at a point of the line: half the gauge to each side of it. */
function railPoints(index: number): [Vec3, Vec3] {
  const { points, ups } = COASTER_LINE;
  const count = points.length;
  const here = points[index % count];
  const next = points[(index + 1) % count];
  const lift = ups[index % count];
  if (!here || !next || !lift) throw new Error("The coaster's line is empty");
  along.set(next.x - here.x, next.y - here.y, next.z - here.z);
  up.set(lift.x, lift.y, lift.z);
  aside.crossVectors(along, up).normalize().multiplyScalar(COASTER.halfGaugeM);
  return [
    { x: here.x + aside.x, y: here.y + aside.y, z: here.z + aside.z },
    { x: here.x - aside.x, y: here.y - aside.y, z: here.z - aside.z },
  ];
}

/** Two rails of beams along the train's line and posts under them, in place of the track's model. */
function addStandInTrack(batches: LunaparkBatches): void {
  const { everyPoints, railM, postEvery, postM, postMinUpY, color } = COASTER.standIn;
  const { points, ups } = COASTER_LINE;
  let step = 0;
  for (let index = 0; index < points.length; index += everyPoints) {
    const [left, right] = railPoints(index);
    const [nextLeft, nextRight] = railPoints(index + everyPoints);
    batches.metal.add(beam(left, nextLeft, railM, color));
    batches.metal.add(beam(right, nextRight, railM, color));
    batches.metal.add(beam(left, right, railM, color));
    const point = points[index];
    const lift = ups[index];
    if (step % postEvery === 0 && point && lift && lift.y > postMinUpY && point.y > railM) {
      batches.metal.add(beam({ ...point, y: GROUND_Y }, { ...point }, postM, color));
    }
    step += 1;
  }
}

/** The roller coaster's track (`config/lunapark/coaster.ts`): the model, or rails and posts drawn by code. */
export function addCoaster(batches: LunaparkBatches, models?: ModelSet): void {
  const { x, y, z } = COASTER.center;
  const matrix = new Matrix4().makeTranslation(x, y, z);
  if (!addFairModel(batches, models, FAIR_MODELS.coaster.track, matrix)) addStandInTrack(batches);
}
