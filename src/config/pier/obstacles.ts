import { degToRad } from "@/lib/geometry";

import { CLUTTER } from "../props";
import type { CircleObstacle, RectObstacle } from "../world";
import {
  PIER_BENCHES,
  PIER_BOLLARDS,
  PIER_CARGO,
  PIER_CARGO_SOLID_M,
  PIER_LAMP,
  PIER_LAMPS,
} from "./decor";
import { PIER_DECK } from "./layout";

/**
 * The pier's solid parts for the navigation grid (stage 12E), derived from the same data the
 * builders use: the lamp posts, the benches, the mooring bollards and, along both edges of the deck,
 * strips of "water" (the walkable floor of the district is a box over the whole bounds, wider than
 * the deck, so the sea beside the deck is closed off here). The deck, the head and the walk to the
 * boat stay open.
 */

export type PierObstacle = RectObstacle | CircleObstacle;

/** A bench's footprint (its length across, its seat's depth and a margin for the back). */
const BENCH_FOOTPRINT = { length: CLUTTER.bench.length, depth: CLUTTER.bench.seatDepth + 0.1 };

/** The water strips reach this far past the deck's edge (they only need to cover the box's inset). */
const WATER_STRIP_DEPTH_M = 1.6;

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

export function pierObstacles(): PierObstacle[] {
  const length = PIER_DECK.maxX - PIER_DECK.minX;
  const middleX = (PIER_DECK.minX + PIER_DECK.maxX) / 2;
  return [
    rect(
      "pier:water:north",
      { x: middleX, z: PIER_DECK.minZ - WATER_STRIP_DEPTH_M / 2 },
      length,
      WATER_STRIP_DEPTH_M,
    ),
    rect(
      "pier:water:south",
      { x: middleX, z: PIER_DECK.maxZ + WATER_STRIP_DEPTH_M / 2 },
      length,
      WATER_STRIP_DEPTH_M,
    ),
    ...PIER_LAMPS.map((lamp) =>
      circle(`pier:lamp:${lamp.id}`, lamp.x, lamp.z, PIER_LAMP.solidRadiusM),
    ),
    ...PIER_BENCHES.map((bench) => {
      // A bench turned a quarter stands across the other way.
      const turned = Math.abs(Math.sin(degToRad(bench.yawDeg))) > 1 / 2;
      const [width, depth] = turned
        ? [BENCH_FOOTPRINT.depth, BENCH_FOOTPRINT.length]
        : [BENCH_FOOTPRINT.length, BENCH_FOOTPRINT.depth];
      return rect(`pier:bench:${bench.id}`, bench, width, depth);
    }),
    ...PIER_CARGO.map((item) =>
      circle(`pier:cargo:${item.id}`, item.x, item.z, PIER_CARGO_SOLID_M[item.kind]),
    ),
    ...PIER_BOLLARDS.xs.map((x) =>
      circle(`pier:bollard:${x}`, x, PIER_BOLLARDS.z, PIER_BOLLARDS.solidRadiusM),
    ),
  ];
}
