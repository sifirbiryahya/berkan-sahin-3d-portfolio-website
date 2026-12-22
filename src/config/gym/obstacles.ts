import { degToRad } from "@/lib/geometry";

import { CLUTTER } from "../props";
import type { CircleObstacle, RectObstacle } from "../world";
import { GYM_BENCHES, GYM_PALMS, LIFEGUARD_TOWER, SHOWER_POST } from "./decor";
import { GYM_SOLIDS, PULLUP, RINGS_FRAME, SITUP } from "./equipment";
import { PULLUP_BAR } from "./fit";
import {
  BATTLE_ROPE,
  CHALK_BUCKET,
  GYM_MIRROR,
  HEAVY_BAG,
  KETTLEBELLS,
  MEDICINE_BALLS,
  PLATE_TREE,
  PLYO_BOXES,
  POWER_RACK,
  TRACTOR_TYRE,
  type GearRound,
  type GearSolid,
} from "./gear";
import { GYM_FLOODLIGHTS, hallFloodlightSpots } from "./floodlights";
import { GYM_AWNING, awningPosts } from "./hall";
import { GYM_PLATFORM, GYM_RAIL_RUNS } from "./layout";
import { GYM_MACHINES, machineFootprint } from "./machines";
import { FREE_WEIGHTS } from "./stations";
import { itemPoint, type ParkItem } from "../park/equipment";

/**
 * The gym's solid parts for the navigation grid (stage 12D), derived from the same data the
 * builders use: the rail round the platform (but not its openings), the posts of the pull-up bar,
 * the sit-up bench, the machines (stage 16: each one's baked bounds, turned and scaled, `machines.ts`),
 * the awning's posts, the hall's floodlight masts, the show equipment, the lifeguard tower, the shower,
 * the benches on the sand and the palms. The platform, the paths and the pier corridor stay open.
 */

export type GymObstacle = RectObstacle | CircleObstacle;

/** Footprint of a bench on the sand (its length across, its seat's depth and a margin for the back). */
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

/** A rectangle in an item's frame: `offsetZ` from the item's centre along its z, across by `width`. */
function itemRect(
  id: string,
  item: ParkItem,
  solid: { width: number; depth: number; offsetX?: number; offsetZ?: number },
): RectObstacle {
  const center = itemPoint(item, { x: solid.offsetX ?? 0, z: solid.offsetZ ?? 0 });
  return rect(id, center, solid.width, solid.depth, item.yawDeg);
}

/** A round footprint of an item: its `offset` from the item's origin turned into the world. */
function itemCircle(id: string, item: ParkItem, solid: GearRound): CircleObstacle {
  const center = itemPoint(item, { x: solid.offsetX ?? 0, z: solid.offsetZ ?? 0 });
  return circle(id, center.x, center.z, solid.radius);
}

/** A box footprint of an item (the decor equipment of `gear.ts`). */
function gearRect(id: string, item: ParkItem, solid: GearSolid): RectObstacle {
  return itemRect(id, item, solid);
}

/** A bench along its item's z: its pad's length and `halfDepth` either side of the middle line. */
function benchSolid(
  id: string,
  item: ParkItem,
  pad: { from: number; to: number },
  halfDepth: number,
): RectObstacle {
  return itemRect(id, item, {
    width: halfDepth * 2,
    depth: pad.to - pad.from,
    offsetZ: (pad.from + pad.to) / 2,
  });
}

export function gymObstacles(): GymObstacle[] {
  const { solidDepthM } = GYM_PLATFORM.rail;
  const rails = GYM_RAIL_RUNS.map((run) => {
    const middle = (run.from + run.to) / 2;
    const length = run.to - run.from;
    return run.alongX
      ? rect(`gym:rail:${run.id}`, { x: middle, z: run.at }, length, solidDepthM, 0)
      : rect(`gym:rail:${run.id}`, { x: run.at, z: middle }, solidDepthM, length, 0);
  });
  const pullupPosts = ([-1, 1] as const).map((side) => {
    const post = itemPoint(PULLUP.item, { x: side * PULLUP.halfWidth, z: PULLUP_BAR.z });
    return circle(`gym:pullup-post:${side}`, post.x, post.z, GYM_SOLIDS.pullupPost.radius);
  });
  const ringsPosts = ([-1, 1] as const).map((side) => {
    const post = itemPoint(RINGS_FRAME.item, { x: side * RINGS_FRAME.halfWidth, z: 0 });
    return circle(`gym:rings-post:${side}`, post.x, post.z, GYM_SOLIDS.ringsPost.radius);
  });
  return [
    ...rails,
    ...pullupPosts,
    benchSolid("gym:sit-up", SITUP.item, SITUP.pad, SITUP.solidHalfDepth),
    ...ringsPosts,
    ...GYM_MACHINES.map((machine) =>
      itemRect(`gym:${machine.id}`, machine.item, machineFootprint(machine)),
    ),
    // The free-weight corner (stage 16D): the dumbbells on the floor and the EZ bar's stand.
    itemRect("gym:free-lateral-raise", FREE_WEIGHTS.lateralRaise, FREE_WEIGHTS.solid),
    itemRect("gym:free-dumbbell-curl", FREE_WEIGHTS.dumbbellCurl, {
      ...FREE_WEIGHTS.solid,
      offsetZ: FREE_WEIGHTS.dumbbellCurlFrontM,
    }),
    itemRect("gym:free-ez-curl", FREE_WEIGHTS.ezCurl, {
      width: FREE_WEIGHTS.solid.width,
      depth: FREE_WEIGHTS.solid.standDepth,
      offsetZ: FREE_WEIGHTS.ezStand.frontM,
    }),
    ...awningPosts().map((post) =>
      circle(`gym:awning-post:${post.id}`, post.x, post.z, GYM_AWNING.solid.radius),
    ),
    ...hallFloodlightSpots().map((mast) =>
      circle(`gym:floodlight:${mast.id}`, mast.x, mast.z, GYM_FLOODLIGHTS.solid.radius),
    ),
    gearRect("gym:power-rack", POWER_RACK.item, POWER_RACK.solid),
    itemCircle("gym:plate-tree", PLATE_TREE.item, PLATE_TREE.solid),
    gearRect("gym:kettlebells", KETTLEBELLS.item, KETTLEBELLS.solid),
    itemCircle("gym:bag-post", HEAVY_BAG.item, HEAVY_BAG.solids.post),
    itemCircle("gym:bag", HEAVY_BAG.item, HEAVY_BAG.solids.bag),
    gearRect("gym:plyo", PLYO_BOXES.item, PLYO_BOXES.solid),
    itemCircle("gym:rope-post", BATTLE_ROPE.item, BATTLE_ROPE.solid),
    itemCircle("gym:tyre", TRACTOR_TYRE.item, TRACTOR_TYRE.solid),
    gearRect("gym:medicine-balls", MEDICINE_BALLS.item, MEDICINE_BALLS.solid),
    itemCircle("gym:chalk", CHALK_BUCKET.item, CHALK_BUCKET.solid),
    gearRect("gym:mirror", GYM_MIRROR.item, GYM_MIRROR.solid),
    rect(
      "gym:lifeguard-tower",
      LIFEGUARD_TOWER.at,
      GYM_SOLIDS.lifeguardTower.width,
      GYM_SOLIDS.lifeguardTower.depth,
      LIFEGUARD_TOWER.yawDeg,
    ),
    circle("gym:shower", SHOWER_POST.at.x, SHOWER_POST.at.z, GYM_SOLIDS.showerPost.radius),
    ...GYM_BENCHES.map((bench) => {
      // A bench turned a quarter stands across the other way.
      const turned = Math.abs(Math.sin(degToRad(bench.yawDeg))) > 1 / 2;
      const [width, depth] = turned
        ? [BENCH_FOOTPRINT.depth, BENCH_FOOTPRINT.length]
        : [BENCH_FOOTPRINT.length, BENCH_FOOTPRINT.depth];
      return rect(`gym:bench:${bench.id}`, bench, width, depth, 0);
    }),
    ...GYM_PALMS.map((palm) =>
      circle(`gym:palm:${palm.id}`, palm.x, palm.z, GYM_SOLIDS.palm.radius),
    ),
  ];
}
