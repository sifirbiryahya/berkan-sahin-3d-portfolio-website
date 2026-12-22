import { Color, type BufferGeometry } from "three";

import { GYM_PATHS, GYM_PLATFORM, GYM_RAIL_RUNS, type GymDetail, type RailRun } from "@/config/gym";
import { boxContains, type GroundBox } from "@/config/districts";

import { mulberry32 } from "@/three/geometry/rng";

import { bulb } from "../lunapark/parts";
import { block } from "../parts/style";
import { EPSILON, meshGeometry } from "./kit";
import { flatQuad } from "../garden/parts";
import type { GymBatches } from "./batches";

const HALF = 1 / 2;

/** The path from the gate and the boardwalk towards the pier: flat strips over the sand floor. */
export function addPaths(batches: GymBatches): void {
  for (const strip of GYM_PATHS.strips) {
    batches.flat.add(flatQuad(strip, GYM_PATHS.lift, strip.color));
  }
}

/** The four painted lines inside the platform's edge: thin strips of light paint over the rubber. */
function lineStrips(box: GroundBox, inset: number, width: number): GroundBox[] {
  const inner = {
    minX: box.minX + inset,
    maxX: box.maxX - inset,
    minZ: box.minZ + inset,
    maxZ: box.maxZ - inset,
  };
  return [
    { ...inner, maxZ: inner.minZ + width },
    { ...inner, minZ: inner.maxZ - width },
    { ...inner, maxX: inner.minX + width },
    { ...inner, minX: inner.maxX - width },
  ];
}

const UP_NORMAL = [0, 1, 0] as const;

/** The tiles of a rubber floor (the platform's, the hall's). */
interface RubberTiles {
  gapM: number;
  underlayDropM: number;
  seed: number;
  gapColor: string;
  shades: readonly string[];
  zones: readonly { box: GroundBox; shades: readonly string[] }[];
}

/** A rubber floor: its box, height, base colour, tiles and the painted line round its inside. */
export interface RubberFloor {
  box: GroundBox;
  lift: number;
  color: string;
  tiles: RubberTiles;
  line: Omit<typeof GYM_PLATFORM.line, "color"> & { color: string };
}

/**
 * The rubber tiles as one geometry: square tiles of `edge` metres over `box` at height `y`, thin
 * gaps between them, each tile one of the `shades` (a fixed pattern from the seed). The last row and
 * column are cut to fit.
 */
function tileSheet(
  box: GroundBox,
  y: number,
  edge: number,
  tiles: RubberTiles,
  floorColor: string,
): BufferGeometry {
  const random = mulberry32(tiles.seed);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const tint = new Color();
  const half = tiles.gapM * HALF;
  for (let x = box.minX; x < box.maxX - EPSILON; x += edge) {
    for (let z = box.minZ; z < box.maxZ - EPSILON; z += edge) {
      const x0 = x + half;
      const x1 = Math.min(x + edge, box.maxX) - half;
      const z0 = z + half;
      const z1 = Math.min(z + edge, box.maxZ) - half;
      const middle = { x: x + (x1 - x0) * HALF + half, z: z + (z1 - z0) * HALF + half };
      const zone = tiles.zones.find((candidate) => boxContains(candidate.box, middle));
      const shades = zone?.shades ?? tiles.shades;
      tint.set(shades[Math.floor(random() * shades.length)] ?? floorColor);
      // Two triangles facing up: (a, d, c) and (a, c, b), like `flatQuad`.
      for (const [px, pz] of [
        [x0, z0],
        [x0, z1],
        [x1, z1],
        [x0, z0],
        [x1, z1],
        [x1, z0],
      ] as const) {
        positions.push(px, y, pz);
        normals.push(...UP_NORMAL);
        colors.push(tint.r, tint.g, tint.b);
      }
    }
  }
  return meshGeometry(positions, normals, colors);
}

/**
 * A rubber floor (the platform, the machine hall): a dark base under square tiles with thin gaps
 * and slightly different shades, and a painted line round its inside. The tile edge is per tier
 * (bigger on the low one).
 */
export function addRubberFloor(batches: GymBatches, detail: GymDetail, floor: RubberFloor): void {
  const { box, lift, line, tiles } = floor;
  batches.flat.add(flatQuad(box, lift - tiles.underlayDropM, tiles.gapColor));
  batches.flat.add(tileSheet(box, lift, detail.tileM, tiles, floor.color));
  for (const strip of lineStrips(box, line.inset, line.width)) {
    batches.flat.add(flatQuad(strip, line.lift, line.color));
  }
}

/** The platform's rubber floor. */
export function addPlatform(batches: GymBatches, detail: GymDetail): void {
  addRubberFloor(batches, detail, GYM_PLATFORM);
}

/** Posts of one run: equal bays, none farther apart than the configured spacing. */
function postPositions(run: RailRun): number[] {
  const length = run.to - run.from;
  const bays = Math.max(1, Math.ceil(length / GYM_PLATFORM.rail.postSpacingM));
  return Array.from({ length: bays + 1 }, (_, i) => run.from + (length * i) / bays);
}

/** One stretch of the rail: its posts and the top and middle bars between them. */
function addRun(batches: GymBatches, run: RailRun): void {
  const { rail, lift } = GYM_PLATFORM;
  const length = run.to - run.from;
  const middle = (run.from + run.to) * HALF;
  const point = (along: number, y: number) =>
    run.alongX ? { x: along, y, z: run.at } : { x: run.at, y, z: along };
  for (const along of postPositions(run)) {
    const top = point(along, lift + rail.height + rail.bulb.liftM);
    batches.glass.add(bulb(top, rail.bulb.radiusM, rail.bulb.color));
    batches.flat.add(
      block({
        size: { x: rail.postSize, y: rail.height, z: rail.postSize },
        at: point(along, lift + rail.height * HALF),
        surface: null,
        color: rail.postColor,
        omit: ["ny"],
      }),
    );
  }
  for (const y of [rail.height - rail.barSize * HALF, rail.middleHeight]) {
    batches.flat.add(
      block({
        size: run.alongX
          ? { x: length, y: rail.barSize, z: rail.barSize }
          : { x: rail.barSize, y: rail.barSize, z: length },
        at: point(middle, lift + y),
        surface: null,
        color: rail.barColor,
      }),
    );
  }
}

/** The low painted-steel rail round the platform, open at the north, south and east. */
export function addRail(batches: GymBatches): void {
  for (const run of GYM_RAIL_RUNS) addRun(batches, run);
}
