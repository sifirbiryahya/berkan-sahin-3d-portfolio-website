import { BULB_COLORS } from "@/config/lunapark/decor";
import {
  SHIP,
  SHIP_BEAMS,
  SHIP_BOXES,
  SHIP_STANDING_BEAMS,
  shipBulbSpots,
} from "@/config/lunapark/ship";
import { GROUND_Y } from "@/config/world";

import { block } from "../parts/style";
import type { LunaparkBatches } from "./batches";
import { beam, bulb, turnedBox } from "./parts";

const HALF = 1 / 2;
const NO_TURN = { x: 0, y: 0, z: 0 } as const;
/** The red trim on top of the platform, and how thick it is. */
const TRIM_M = 0.08;
const TRIM_OVERHANG_M = 0.1;

/**
 * The swinging ship's standing parts, in world coordinates: the two A-frames with their cross
 * braces, the axle between them and the low platform the riders step from.
 */
export function addShipStanding(batches: LunaparkBatches): void {
  for (const part of SHIP_STANDING_BEAMS) {
    // The legs, the axle and the brass collars are steel (the metal mesh); the cross brace is painted.
    const target = part.metal ? batches.metal : batches.flat;
    target.add(beam(part.from, part.to, part.size, part.color));
  }
  const { center, platform } = SHIP;
  const z = center.z + platform.offsetZ;
  batches.timber.add(
    block({
      size: { x: platform.width, y: platform.height, z: platform.depth },
      at: { x: center.x, y: GROUND_Y + platform.height * HALF, z },
      surface: "timber",
      color: platform.color,
      omit: ["ny"],
    }),
  );
  batches.flat.add(
    block({
      size: {
        x: platform.width + TRIM_OVERHANG_M,
        y: TRIM_M,
        z: platform.depth + TRIM_OVERHANG_M,
      },
      at: { x: center.x, y: GROUND_Y + platform.height + TRIM_M * HALF, z },
      surface: null,
      color: platform.trim,
      omit: ["ny"],
    }),
  );
}

/**
 * The ship itself, in the frame of its pivot (the axle): hull, benches, lap bars, arms, the figurehead,
 * the mast with its pennants (all vertex-coloured, in the moving mesh) and a row of bulbs on the
 * gunwales (the glass mesh, so they shine at night and bloom on the high tier); the steel arms, chrome lap bars, brass trim, figurehead and mast cap are on the moving metal mesh).
 */
export function addShip(batches: LunaparkBatches): void {
  for (const box of SHIP_BOXES) {
    const target = box.metal ? batches.shipMetal : batches.ship;
    target.add(turnedBox(box.size, box.at, box.turn ?? NO_TURN, box.color));
  }
  for (const part of SHIP_BEAMS) {
    const target = part.metal ? batches.shipMetal : batches.ship;
    target.add(beam(part.from, part.to, part.size, part.color));
  }
  shipBulbSpots().forEach((spot, index) => {
    batches.shipBulbs.add(
      bulb(
        spot,
        SHIP.decor.bulbs.radiusM,
        BULB_COLORS[index % BULB_COLORS.length] ?? BULB_COLORS[0],
      ),
    );
  });
}
