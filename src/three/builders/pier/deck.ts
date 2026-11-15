import {
  PIER_DECK,
  PIER_HEAD,
  PIER_LOOK,
  PIER_RAIL,
  PIER_TOP_Y,
  PIER_LAMPS,
  type PierRailRun,
} from "@/config/pier";
import type { GroundBox } from "@/config/districts";

import { cylinderGeometry, place } from "@/three/geometry/shapes";
import { prepare } from "@/three/geometry/attributes";

import { isBuilt } from "../park/decor";
import { block, styled } from "../parts/style";
import type { PierBatches } from "./batches";

const HALF = 1 / 2;

/** The planks: the long deck and the head, a slab each (they meet at the head's west edge, not overlap). */
export function addPlanks(batches: PierBatches): void {
  const { slabThickness, plankColor } = PIER_LOOK;
  for (const box of [PIER_DECK, PIER_HEAD]) {
    batches.planks.add(
      block({
        size: { x: box.maxX - box.minX, y: slabThickness, z: box.maxZ - box.minZ },
        at: {
          x: (box.minX + box.maxX) * HALF,
          y: PIER_TOP_Y - slabThickness * HALF,
          z: (box.minZ + box.maxZ) * HALF,
        },
        surface: "planks",
        color: plankColor,
      }),
    );
  }
}

/** Piles in pairs (one each side of the box) every `spacingM` along x, from the box's west edge to its east one. */
function addPiles(batches: PierBatches, box: GroundBox): void {
  const { pile, timberColor, slabThickness } = PIER_LOOK;
  const length = box.maxX - box.minX;
  const pairs = Math.max(1, Math.round(length / pile.spacingM));
  const height = PIER_TOP_Y - slabThickness - pile.bottom;
  for (let i = 0; i <= pairs; i += 1) {
    const x = box.minX + pile.inset + ((length - pile.inset * 2) * i) / pairs;
    for (const z of [box.minZ + pile.inset, box.maxZ - pile.inset]) {
      const post = cylinderGeometry(pile.radius, pile.radius, height, pile.segments);
      place(post, { position: { x, y: pile.bottom, z } });
      batches.timber.add(styled(prepare(post), "timber", timberColor));
    }
  }
}

/** The beams under the planks: two along the deck and head, crossbeams every `crossSpacingM`; and the piles. */
export function addStructure(batches: PierBatches): void {
  const { beam, timberColor, slabThickness } = PIER_LOOK;
  const y = PIER_TOP_Y - slabThickness - beam.size * HALF;
  for (const box of [PIER_DECK, PIER_HEAD]) {
    const length = box.maxX - box.minX;
    const width = box.maxZ - box.minZ;
    for (const z of [box.minZ + beam.inset, box.maxZ - beam.inset]) {
      batches.timber.add(
        block({
          size: { x: length, y: beam.size, z: beam.size },
          at: { x: (box.minX + box.maxX) * HALF, y, z },
          surface: "timber",
          color: timberColor,
        }),
      );
    }
    const crossings = Math.max(1, Math.round(length / beam.crossSpacingM));
    for (let i = 0; i <= crossings; i += 1) {
      batches.timber.add(
        block({
          size: { x: beam.size, y: beam.size, z: width },
          at: { x: box.minX + (length * i) / crossings, y, z: (box.minZ + box.maxZ) * HALF },
          surface: "timber",
          color: timberColor,
        }),
      );
    }
    addPiles(batches, box);
  }
}

/** Posts of one rail run: equal bays, none farther apart than the configured spacing. */
export function railPostPositions(run: PierRailRun): number[] {
  const length = run.to - run.from;
  const bays = Math.max(1, Math.ceil(length / PIER_RAIL.postSpacingM));
  return Array.from({ length: bays + 1 }, (_, i) => run.from + (length * i) / bays);
}

/** Is a lamp post standing at this point of a rail run (it takes the place of a rail post)? */
function lampAt(run: PierRailRun, along: number): boolean {
  return PIER_LAMPS.some((lamp) => {
    const lampAlong = run.alongX ? lamp.x : lamp.z;
    const lampAt = run.alongX ? lamp.z : lamp.x;
    return (
      Math.abs(lampAt - run.at) < PIER_RAIL.postSize &&
      Math.abs(lampAlong - along) < PIER_RAIL.postSize
    );
  });
}

/** The rope rail: a post at every bay (but where a lamp stands) and a rope along each run. */
export function addRail(batches: PierBatches, foliageScale: number): void {
  const { postSize, postHeight, ropeSize, ropeHeight, postColor, ropeColor } = PIER_RAIL;
  for (const run of PIER_RAIL.runs) {
    if (!isBuilt(run.essential, foliageScale)) continue;
    const length = run.to - run.from;
    const point = (along: number, y: number) =>
      run.alongX ? { x: along, y, z: run.at } : { x: run.at, y, z: along };
    for (const along of railPostPositions(run)) {
      if (lampAt(run, along)) continue;
      batches.timber.add(
        block({
          size: { x: postSize, y: postHeight, z: postSize },
          at: point(along, PIER_TOP_Y + postHeight * HALF),
          surface: "timber",
          color: postColor,
          omit: ["ny"],
        }),
      );
    }
    batches.flat.add(
      block({
        size: run.alongX
          ? { x: length, y: ropeSize, z: ropeSize }
          : { x: ropeSize, y: ropeSize, z: length },
        at: point(run.from + length * HALF, PIER_TOP_Y + ropeHeight),
        surface: null,
        color: ropeColor,
      }),
    );
  }
}
