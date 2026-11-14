import { degToRad } from "@/lib/geometry";

import { CLUTTER } from "../props";
import type { CircleObstacle, RectObstacle } from "../world";
import { GYM_BENCHES, GYM_PALMS, LIFEGUARD_TOWER, SHOWER_POST } from "./decor";
import {
  BENCH_PRESS,
  DUMBBELL_RACK,
  GYM_SOLIDS,
  PARALLEL_BARS,
  PULLUP,
  RINGS_FRAME,
  SITUP,
  SQUAT_RACK,
} from "./equipment";
import { PULLUP_BAR } from "./fit";
import { GYM_PLATFORM, GYM_RAIL_RUNS } from "./layout";
import { itemPoint, type ParkItem } from "../park/equipment";

/**
 * The gym's solid parts for the navigation grid (stage 12D), derived from the same data the
 * builders use: the rail round the platform (but not its openings), the posts of the pull-up bar,
 * the two benches with their rack and roller, the show equipment, the lifeguard tower, the shower,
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
    benchSolid("gym:bench-press", BENCH_PRESS.item, BENCH_PRESS.pad, BENCH_PRESS.solidHalfDepth),
    benchSolid("gym:sit-up", SITUP.item, SITUP.pad, SITUP.solidHalfDepth),
    itemRect("gym:parallel-bars", PARALLEL_BARS.item, GYM_SOLIDS.parallelBars),
    ...ringsPosts,
    itemRect("gym:squat-rack", SQUAT_RACK.item, GYM_SOLIDS.squatRack),
    itemRect("gym:dumbbell-rack", DUMBBELL_RACK.item, DUMBBELL_RACK.solid),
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
