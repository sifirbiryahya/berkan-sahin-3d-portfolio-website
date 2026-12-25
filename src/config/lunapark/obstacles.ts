import { degToRad } from "@/lib/geometry";

import { CLUTTER } from "../props";
import type { CircleObstacle, RectObstacle } from "../world";
import { BUMPER_FOOTPRINT } from "./bumper";
import { CAROUSEL } from "./carousel";
import { COASTER, COASTER_SIGN_POSTS_X, COASTER_STATION } from "./coaster";
import {
  LANTERN,
  LIGHT_POSTS,
  LIGHT_STRING,
  LUNAPARK_ARCH,
  LUNAPARK_BENCHES,
  LUNAPARK_BIN_SOLID_M,
  LUNAPARK_BINS,
  LUNAPARK_LANTERNS,
} from "./decor";
import { FAIR_PLACES } from "./places";
import { SHIP, SHIP_PLATFORM } from "./ship";
import { WHEEL } from "./wheel";

/**
 * The fun fair's solid parts for the navigation grid, derived from the same data the builders use:
 * the arch's masts, the placed models, the light posts, the lanterns, the benches and bins; the
 * wheel's legs, its deck's rails and the lower part where its cabins pass at head height; the
 * carousel's platform and the garden round it (open to the south); the bumper cars' arena; the ship's A-frames, hull (it
 * hangs over the ground), platform and stairs; and the ground under the roller coaster, its
 * station and its sign. The main
 * path and the walks to the boarding points stay open.
 */

export type LunaparkObstacle = RectObstacle | CircleObstacle;

/** A bench's footprint (its length across, its seat's depth and a margin for the back). */
const BENCH_FOOTPRINT = { length: CLUTTER.bench.length, depth: CLUTTER.bench.seatDepth + 0.1 };

const HALF = 1 / 2;
const FULL_TURN_DEG = 360;

function rect(
  id: string,
  center: { x: number; z: number },
  width: number,
  depth: number,
  yawDeg = 0,
): RectObstacle {
  return {
    kind: "rect",
    id,
    center: { x: center.x, y: 0, z: center.z },
    yawDeg,
    width,
    depth,
  };
}

function circle(id: string, x: number, z: number, radius: number): CircleObstacle {
  return { kind: "circle", id, center: { x, y: 0, z }, radius };
}

/** The four feet of a frame: `dx` to each side of its middle, `dz` to its front and back. */
function feet(
  id: string,
  center: { x: number; z: number },
  dx: number,
  dz: number,
  radius: number,
): LunaparkObstacle[] {
  return ([-1, 1] as const).flatMap((side) =>
    ([-1, 1] as const).map((end) =>
      circle(`${id}:${side}:${end}`, center.x + side * dx, center.z + end * dz, radius),
    ),
  );
}

function wheelObstacles(): LunaparkObstacle[] {
  const { center, legs, deck, lowerSolid } = WHEEL;
  return [
    ...feet("lunapark:wheel:leg", center, legs.groundDx, legs.groundDz, legs.solidRadiusM),
    ...deck.rails.map(({ id, from, to }) =>
      rect(
        `lunapark:wheel:rail:${id}`,
        { x: center.x + (from.x + to.x) * HALF, z: center.z + (from.z + to.z) * HALF },
        Math.abs(to.x - from.x) + deck.railSolidM,
        Math.abs(to.z - from.z) + deck.railSolidM,
      ),
    ),
    rect("lunapark:wheel:lower", center, lowerSolid.halfWidth * 2, lowerSolid.depth),
  ];
}

/** The carousel's platform, and the garden round it as a ring of circles with a gap to the south. */
function carouselObstacles(): LunaparkObstacle[] {
  const { center, solidRadiusM, garden } = CAROUSEL;
  const ringM = (garden.innerM + garden.outerM) * HALF;
  const ring: LunaparkObstacle[] = [];
  for (let k = 0; k < garden.count; k += 1) {
    const deg = (k * FULL_TURN_DEG) / garden.count;
    // Degrees from south, whichever way round.
    if (Math.min(deg, FULL_TURN_DEG - deg) < garden.openingDeg) continue;
    const rad = degToRad(deg);
    ring.push(
      circle(
        `lunapark:garden:${k}`,
        center.x + ringM * Math.sin(rad),
        center.z + ringM * Math.cos(rad),
        garden.solidM,
      ),
    );
  }
  const { queue, kiosk } = garden;
  return [
    circle("lunapark:carousel", center.x, center.z, solidRadiusM),
    ...ring,
    rect(
      "lunapark:queue",
      { x: center.x + kiosk.x, z: center.z - (queue.fromM + queue.toM) * HALF },
      queue.width,
      queue.toM - queue.fromM,
    ),
  ];
}

function shipObstacles(): LunaparkObstacle[] {
  const { center, frames, solid } = SHIP;
  const { minX, stairsFootX, z, depthM } = SHIP_PLATFORM;
  return [
    ...feet("lunapark:ship:leg", center, frames.groundDx, frames.dz, frames.solidRadiusM),
    rect("lunapark:ship:hull", center, solid.halfWidth * 2, solid.halfDepth * 2),
    rect(
      "lunapark:ship:platform",
      { x: (minX + stairsFootX) * HALF, z },
      stairsFootX - minX,
      depthM,
    ),
  ];
}

/** The ground under the track, the station with its stairs and the posts of its sign. */
function coasterObstacles(): LunaparkObstacle[] {
  const { minX, maxX, minZ, maxZ } = COASTER.solid;
  const { footprint, yawDeg } = COASTER_STATION;
  return [
    rect(
      "lunapark:coaster",
      { x: (minX + maxX) * HALF, z: (minZ + maxZ) * HALF },
      maxX - minX,
      maxZ - minZ,
    ),
    rect("lunapark:coaster:station", footprint.center, footprint.lengthM, footprint.widthM, yawDeg),
    ...COASTER_SIGN_POSTS_X.map((x, index) =>
      circle(
        `lunapark:coaster:sign:${index}`,
        x,
        COASTER.signBoard.center.z,
        COASTER.signBoard.solidM,
      ),
    ),
  ];
}

/** The bumper cars' arena with its wall (the posts of its sign stand on the wall). */
function bumperObstacle(): LunaparkObstacle {
  const { minX, maxX, minZ, maxZ } = BUMPER_FOOTPRINT;
  return rect(
    "lunapark:bumper",
    { x: (minX + maxX) * HALF, z: (minZ + maxZ) * HALF },
    maxX - minX,
    maxZ - minZ,
  );
}

export function lunaparkObstacles(): LunaparkObstacle[] {
  return [
    ...([-1, 1] as const).map((side) =>
      circle(
        `lunapark:arch:${side}`,
        LUNAPARK_ARCH.x + side * LUNAPARK_ARCH.postOffsetX,
        LUNAPARK_ARCH.z,
        LUNAPARK_ARCH.solidM,
      ),
    ),
    ...FAIR_PLACES.map((place) =>
      rect(
        `lunapark:place:${place.id}`,
        place,
        place.footprint.width,
        place.footprint.depth,
        place.yawDeg,
      ),
    ),
    ...LUNAPARK_BINS.map((bin) => circle(`lunapark:${bin.id}`, bin.x, bin.z, LUNAPARK_BIN_SOLID_M)),
    ...LUNAPARK_LANTERNS.map((lantern) =>
      circle(`lunapark:lantern:${lantern.id}`, lantern.x, lantern.z, LANTERN.solidM),
    ),
    ...LIGHT_POSTS.map((post) =>
      circle(`lunapark:light:${post.id}`, post.x, post.z, LIGHT_STRING.solidM),
    ),
    ...LUNAPARK_BENCHES.map((bench) =>
      rect(
        `lunapark:bench:${bench.id}`,
        bench,
        BENCH_FOOTPRINT.length,
        BENCH_FOOTPRINT.depth,
        bench.yawDeg,
      ),
    ),
    ...wheelObstacles(),
    ...carouselObstacles(),
    ...shipObstacles(),
    ...coasterObstacles(),
    bumperObstacle(),
  ];
}
