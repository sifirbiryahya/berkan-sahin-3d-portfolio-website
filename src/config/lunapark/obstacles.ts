import { degToRad } from "@/lib/geometry";

import { CLUTTER } from "../props";
import type { CircleObstacle, RectObstacle } from "../world";
import { CAROUSEL } from "./carousel";
import {
  LIGHT_POSTS,
  LIGHT_STRING,
  LUNAPARK_ARCH,
  LUNAPARK_ARCH_MODEL,
  LUNAPARK_BENCHES,
  LUNAPARK_BIN_SOLID_M,
  LUNAPARK_BINS,
  LUNAPARK_QUEUE,
  LUNAPARK_QUEUE_FOOTPRINT,
  LUNAPARK_STALL_FOOTPRINT,
  LUNAPARK_STALLS,
  TICKET_BOOTH,
} from "./decor";
import { SHIP } from "./ship";
import { WHEEL } from "./wheel";

/**
 * The fun fair's solid parts for the navigation grid (stage 12F), derived from the same data the
 * builders use: the arch posts, the ticket booth, the light posts, the benches, the wheel's legs,
 * loading platform and the lower part where its cabins pass at head height, the carousel's platform,
 * and the ship's A-frames, hull (it hangs over the ground) and platform. The main path, the
 * carousel's apron and the walks to the three boarding points stay open.
 */

export type LunaparkObstacle = RectObstacle | CircleObstacle;

/** A bench's footprint (its length across, its seat's depth and a margin for the back). */
const BENCH_FOOTPRINT = { length: CLUTTER.bench.length, depth: CLUTTER.bench.seatDepth + 0.1 };

function rect(
  id: string,
  center: { x: number; z: number },
  width: number,
  depth: number,
): RectObstacle {
  return { kind: "rect", id, center: { ...center, y: 0 }, yawDeg: 0, width, depth };
}

function circle(id: string, x: number, z: number, radius: number): CircleObstacle {
  return { kind: "circle", id, center: { x, y: 0, z }, radius };
}

function wheelObstacles(): LunaparkObstacle[] {
  const { center, legs, platform, lowerSolid } = WHEEL;
  const legObstacles = ([-1, 1] as const).flatMap((side) =>
    ([-1, 1] as const).map((end) =>
      circle(
        `lunapark:wheel:leg:${side}:${end}`,
        center.x + side * legs.groundDx,
        center.z + end * legs.groundDz,
        legs.solidRadiusM,
      ),
    ),
  );
  return [
    ...legObstacles,
    rect(
      "lunapark:wheel:platform",
      { x: center.x, z: center.z + platform.offsetZ },
      platform.width,
      platform.depth,
    ),
    rect(
      "lunapark:wheel:lower",
      { x: center.x, z: center.z },
      lowerSolid.halfWidth * 2,
      lowerSolid.depth,
    ),
  ];
}

function shipObstacles(): LunaparkObstacle[] {
  const { center, frames, platform, solid } = SHIP;
  const legObstacles = ([-1, 1] as const).flatMap((side) =>
    ([-1, 1] as const).map((end) =>
      circle(
        `lunapark:ship:leg:${side}:${end}`,
        center.x + side * frames.groundDx,
        center.z + end * frames.dz,
        frames.solidRadiusM,
      ),
    ),
  );
  return [
    ...legObstacles,
    rect("lunapark:ship:hull", center, solid.halfWidth * 2, solid.halfDepth * 2),
    rect(
      "lunapark:ship:platform",
      { x: center.x, z: center.z + platform.offsetZ },
      platform.width,
      platform.depth,
    ),
  ];
}

export function lunaparkObstacles(): LunaparkObstacle[] {
  return [
    // The two buildings of the gatehouse (the procedural arch's posts stand inside them).
    ...([-1, 1] as const).map((side) =>
      rect(
        `lunapark:arch:${side}`,
        {
          x: LUNAPARK_ARCH.x + side * LUNAPARK_ARCH_MODEL.buildingOffsetX,
          z: LUNAPARK_ARCH_MODEL.z,
        },
        LUNAPARK_ARCH_MODEL.buildingWidthM,
        LUNAPARK_ARCH_MODEL.buildingDepthM,
      ),
    ),
    rect(
      "lunapark:booth",
      { x: TICKET_BOOTH.x, z: TICKET_BOOTH.z },
      TICKET_BOOTH.footprint.alongX + TICKET_BOOTH.solidM * 2,
      TICKET_BOOTH.footprint.alongZ + TICKET_BOOTH.solidM * 2,
    ),
    // A stall faces east or west, so it is wider along x than along z.
    ...LUNAPARK_STALLS.map((stall) =>
      rect(
        `lunapark:stall:${stall.id}`,
        stall,
        LUNAPARK_STALL_FOOTPRINT.alongX,
        LUNAPARK_STALL_FOOTPRINT.alongZ,
      ),
    ),
    ...LUNAPARK_BINS.map((bin) => circle(`lunapark:${bin.id}`, bin.x, bin.z, LUNAPARK_BIN_SOLID_M)),
    ...LUNAPARK_QUEUE.map((piece) =>
      rect(
        `lunapark:queue:${piece.id}`,
        piece,
        LUNAPARK_QUEUE_FOOTPRINT.length,
        LUNAPARK_QUEUE_FOOTPRINT.width,
      ),
    ),
    ...LIGHT_POSTS.map((post) =>
      circle(`lunapark:light:${post.id}`, post.x, post.z, LIGHT_STRING.solidM),
    ),
    ...LUNAPARK_BENCHES.map((bench) => {
      // A bench turned a quarter stands across the other way.
      const turned = Math.abs(Math.sin(degToRad(bench.yawDeg))) > 1 / 2;
      const [width, depth] = turned
        ? [BENCH_FOOTPRINT.depth, BENCH_FOOTPRINT.length]
        : [BENCH_FOOTPRINT.length, BENCH_FOOTPRINT.depth];
      return rect(`lunapark:bench:${bench.id}`, bench, width, depth);
    }),
    ...wheelObstacles(),
    circle("lunapark:carousel", CAROUSEL.center.x, CAROUSEL.center.z, CAROUSEL.solidRadiusM),
    ...shipObstacles(),
  ];
}
