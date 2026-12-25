import { Matrix4, Vector3 } from "three";

import {
  COASTER,
  COASTER_CAR_BOXES,
  COASTER_LINE,
  COASTER_SIGN_POSTS_X,
  COASTER_STATION,
} from "@/config/lunapark/coaster";
import { FAIR_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";
import type { Vec3 } from "@/lib/geometry";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { ModelSet } from "@/three/models/modelSet";

import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { addFairModel } from "./fairModels";
import { beam, lowScaled, scaledSign, tierSign, turnedBox } from "./parts";
import { addPlatform } from "./platform";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;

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

/** The station west of the train's stop, and its name in bulbs on a board between two posts. */
function addStation(batches: LunaparkBatches, foliageScale: number): void {
  const { station, sign, signBoard } = COASTER;
  const { middle, yawDeg, deckY } = COASTER_STATION;
  addPlatform(batches, instanceMatrix({ ...middle, y: GROUND_Y }, yawDeg), {
    lengthM: station.lengthM,
    widthM: station.widthM,
    heightM: deckY - GROUND_Y,
    stairs: station.stairs,
    railSides: [1, -1],
    // The end at the train stays open.
    endRail: false,
  });
  const { center, thickness, postM, trimM, colors, bulbLiftM } = signBoard;
  const scale = lowScaled(foliageScale, COASTER.signLowScale);
  const width = signBoard.width * scale;
  const height = signBoard.height * scale;
  batches.flat.add(
    block({
      size: { x: width, y: height, z: thickness },
      at: center,
      surface: null,
      color: colors.board,
    }),
  );
  const top = center.y + height * HALF;
  for (const y of [center.y - height * HALF, top]) {
    batches.flat.add(
      block({
        size: { x: width + trimM, y: trimM, z: thickness + trimM },
        at: { ...center, y },
        surface: null,
        color: colors.trim,
      }),
    );
  }
  for (const x of COASTER_SIGN_POSTS_X) {
    const z = center.z - (thickness + postM) * HALF;
    batches.flat.add(beam({ x, y: GROUND_Y, z }, { x, y: top, z }, postM, colors.post));
  }
  const face = { ...center, z: center.z + thickness * HALF + bulbLiftM };
  for (const part of tierSign(scaledSign(sign, scale), face, foliageScale)) {
    batches.bulbs.add(part);
  }
}

/** A car of the train (one, in its own frame): the model, or a car of boxes. */
export function addCar(batches: LunaparkBatches, models?: ModelSet): void {
  if (addFairModel(batches.car, models, FAIR_MODELS.coaster.cart, new Matrix4())) return;
  for (const box of COASTER_CAR_BOXES) {
    batches.car.flat.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
  }
}

/**
 * The roller coaster's standing parts (`config/lunapark/coaster.ts`): its track (the model, or rails
 * and posts drawn by code) and its station.
 */
export function addCoaster(
  batches: LunaparkBatches,
  foliageScale: number,
  models?: ModelSet,
): void {
  const { x, y, z } = COASTER.center;
  const matrix = new Matrix4().makeTranslation(x, y, z);
  if (!addFairModel(batches, models, FAIR_MODELS.coaster.track, matrix)) addStandInTrack(batches);
  addStation(batches, foliageScale);
}
