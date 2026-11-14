import { GYM_PATHS, GYM_PLATFORM, GYM_RAIL_RUNS, type RailRun } from "@/config/gym";
import type { GroundBox } from "@/config/districts";

import { block } from "../parts/style";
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

/** The rubber platform with a painted line round its inside. */
export function addPlatform(batches: GymBatches): void {
  const { box, lift, color, line } = GYM_PLATFORM;
  batches.flat.add(flatQuad(box, lift, color));
  for (const strip of lineStrips(box, line.inset, line.width)) {
    batches.flat.add(flatQuad(strip, line.lift, line.color));
  }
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
