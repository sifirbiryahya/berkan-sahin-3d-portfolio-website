import { Matrix4 } from "three";

import { BULB_COLORS } from "@/config/lunapark/decor";
import {
  SHIP,
  SHIP_BEAMS,
  SHIP_BENCH_BOXES,
  SHIP_BOXES,
  SHIP_PLATFORM,
  SHIP_STANDING_BEAMS,
  shipBulbSpots,
} from "@/config/lunapark/ship";
import { FAIR_MODELS } from "@/config/models";
import { GROUND_Y } from "@/config/world";

import type { ModelSet } from "@/three/models/modelSet";

import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { addFairModel } from "./fairModels";
import { beam, bulb, turnedBox } from "./parts";
import { addPlatform } from "./platform";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;

/**
 * The swinging ship's standing parts, in world coordinates: the two A-frames with their cross
 * braces, the axle between them and the platform the riders step from, with its stairs to the east.
 */
export function addShipStanding(batches: LunaparkBatches): void {
  for (const part of SHIP_STANDING_BEAMS) {
    // The legs, the axle and the brass collars are steel (the metal mesh); the cross brace is painted.
    const target = part.metal ? batches.metal : batches.flat;
    target.add(beam(part.from, part.to, part.size, part.color));
  }
  const { platform } = SHIP;
  const { minX, maxX, z, depthM } = SHIP_PLATFORM;
  addPlatform(batches, new Matrix4().makeTranslation((minX + maxX) * HALF, GROUND_Y, z), {
    lengthM: maxX - minX,
    widthM: depthM,
    heightM: platform.height,
    stairs: platform.stairs,
    railSides: [1],
  });
}

/**
 * The ship itself, in the frame of its pivot (the axle): the hull with its sails (the model, or a
 * hull of boxes), the riders' benches with their lap bars, the steel arms, and the bulbs down the
 * arms (glass, so they shine at night).
 */
export function addShip(batches: LunaparkBatches, models?: ModelSet): void {
  const moving = batches.ship;
  const hung = new Matrix4().makeTranslation(0, -SHIP.armM, 0);
  const modelled = addFairModel(moving, models, FAIR_MODELS.ship, hung);
  for (const box of modelled ? SHIP_BENCH_BOXES : [...SHIP_BOXES, ...SHIP_BENCH_BOXES]) {
    const target = box.metal ? moving.metal : moving.flat;
    target.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
  }
  for (const part of SHIP_BEAMS) {
    const target = part.metal ? moving.metal : moving.flat;
    target.add(beam(part.from, part.to, part.size, part.color));
  }
  shipBulbSpots().forEach((spot, index) => {
    const color = BULB_COLORS[index % BULB_COLORS.length] ?? BULB_COLORS[0];
    moving.bulbs.add(bulb(spot, SHIP.decor.bulbs.radiusM, color));
  });
  // The hub the arms hang from, round the axle.
  const { hub } = SHIP.arms;
  for (const side of [-1, 1]) {
    moving.metal.add(
      block({
        size: { x: hub.sizeM, y: hub.sizeM, z: hub.lengthM },
        at: { x: 0, y: 0, z: side * (SHIP.hull.widthM * HALF + SHIP.arms.dz) },
        surface: null,
        color: hub.color,
      }),
    );
  }
}
