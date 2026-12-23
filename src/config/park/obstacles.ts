import { degToRad } from "@/lib/geometry";

import { LAMP_POST } from "../lampPost";
import { DISTRICT_MODELS } from "../models";
import { modelSize } from "../roomModels";
import type { CircleObstacle, RectObstacle } from "../world";
import { CLUTTER } from "../props";
import {
  PARK_BENCHES,
  PARK_BINS,
  PARK_BIN,
  PARK_CRATES,
  PARK_FOUNTAIN,
  PARK_LAMPS,
  PARK_TREE,
  PARK_TREES,
  PARK_UTILITY_BOX,
} from "./decor";
import {
  MONKEY_BARS,
  PARK_SOLIDS,
  SANDBOX,
  SEESAW,
  SLIDE,
  SPRING_RIDER,
  SWING_SET,
  TOWER,
  itemPoint,
  type ParkItem,
} from "./equipment";

/**
 * The park's solid parts for the navigation grid (stage 12C), derived from the same data the
 * builders use: the swing set, the slide, the tower, the seesaw, the sandbox, the spring riders,
 * the feet and the step of the monkey bars (the character walks under the rungs), the benches, the
 * trees, the lamps, the bins, the crates, the utility cabinet and the fountain. The paths and the pads stay walkable.
 */

export type ParkObstacle = RectObstacle | CircleObstacle;

/** Footprint of a bench (its length across, its seat's depth and a margin for the backrest). */
const BENCH_FOOTPRINT = { length: CLUTTER.bench.length, depth: CLUTTER.bench.seatDepth + 0.1 };

function rect(
  id: string,
  center: { x: number; z: number },
  width: number,
  depth: number,
  yawDeg: number,
): RectObstacle {
  return { kind: "rect", id, center: { ...center, y: 0 }, yawDeg, width, depth };
}

function circle(id: string, x: number, z: number, radius: number): CircleObstacle {
  return { kind: "circle", id, center: { x, y: 0, z }, radius };
}

/** A solid of an item, as a rectangle: `offsetX`/`offsetZ` are in the item's frame. */
function itemRect(
  id: string,
  item: ParkItem,
  solid: { width: number; depth: number; offsetX: number; offsetZ: number },
): RectObstacle {
  const center = itemPoint(item, { x: solid.offsetX, z: solid.offsetZ });
  return rect(id, { x: center.x, z: center.z }, solid.width, solid.depth, item.yawDeg);
}

/** The footprint of a crate or the cabinet: the baked model's size (the procedural stand-in has the same). */
function footprint(modelId: string, margin = 0): { width: number; depth: number } {
  const size = modelSize(modelId);
  return { width: size.width + margin * 2, depth: size.depth + margin * 2 };
}

export function parkObstacles(): ParkObstacle[] {
  const barFeet = ([-1, 1] as const).flatMap((endSign) =>
    ([-1, 1] as const).map((sideSign) => {
      const at = itemPoint(MONKEY_BARS.item, {
        x: endSign * (MONKEY_BARS.length / 2),
        z: sideSign * MONKEY_BARS.legSpread,
      });
      return circle(
        `park:bars-foot:${endSign}:${sideSign}`,
        at.x,
        at.z,
        PARK_SOLIDS.barFoot.radius,
      );
    }),
  );
  return [
    itemRect("park:swing", SWING_SET.item, PARK_SOLIDS.swing),
    itemRect("park:slide", SLIDE.item, PARK_SOLIDS.slide),
    itemRect("park:tower", TOWER.item, PARK_SOLIDS.tower),
    itemRect("park:seesaw", SEESAW.item, PARK_SOLIDS.seesaw),
    itemRect("park:sandbox", SANDBOX.item, PARK_SOLIDS.sandbox),
    itemRect("park:bars-step", MONKEY_BARS.item, PARK_SOLIDS.barStep),
    ...barFeet,
    ...SPRING_RIDER.items.map((item, index) =>
      circle(`park:spring-rider:${index}`, item.at.x, item.at.z, SPRING_RIDER.solidRadius),
    ),
    ...PARK_BENCHES.map((bench) => {
      // A bench turned a quarter stands across the other way.
      const turned = Math.abs(Math.sin(degToRad(bench.yawDeg))) > 1 / 2;
      const [width, depth] = turned
        ? [BENCH_FOOTPRINT.depth, BENCH_FOOTPRINT.length]
        : [BENCH_FOOTPRINT.length, BENCH_FOOTPRINT.depth];
      return rect(`park:bench:${bench.id}`, bench, width, depth, 0);
    }),
    ...PARK_TREES.map((tree) =>
      circle(`park:tree:${tree.id}`, tree.x, tree.z, PARK_TREE.solidRadius * tree.scale),
    ),
    ...PARK_LAMPS.map((lamp) =>
      circle(`park:lamp:${lamp.id}`, lamp.x, lamp.z, LAMP_POST.solidRadius),
    ),
    ...PARK_BINS.map((bin) => circle(`park:bin:${bin.id}`, bin.x, bin.z, PARK_BIN.solidRadius)),
    ...PARK_CRATES.map((crate) => {
      const { width, depth } = footprint(DISTRICT_MODELS.park.crates[crate.model]);
      return rect(`park:crate:${crate.id}`, crate, width, depth, crate.yawDeg);
    }),
    (() => {
      const { width, depth } = footprint(DISTRICT_MODELS.park.utilityBox, PARK_UTILITY_BOX.margin);
      return rect("park:utility-box", PARK_UTILITY_BOX, width, depth, PARK_UTILITY_BOX.yawDeg);
    })(),
    circle("park:fountain", PARK_FOUNTAIN.at.x, PARK_FOUNTAIN.at.z, PARK_FOUNTAIN.solidRadius),
  ];
}
