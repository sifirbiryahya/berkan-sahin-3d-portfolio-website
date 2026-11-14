import { ROSE_ARCH, archPostX } from "@/config/garden";

import { block } from "../parts/style";
import { between, mulberry32, spread, type Random } from "@/three/geometry/rng";
import { place } from "@/three/geometry/shapes";

import { roseBloom, roseLeaf } from "../flowers/rose";
import { bar } from "../playground/parts";
import type { GardenBatches } from "./batches";

const HALF = 0.5;
const FULL_TURN = Math.PI * 2;

/**
 * A climbing-rose cluster at a point of the arch: leaves round it and blooms facing out of the arch
 * (+z), a little in front of it.
 */
function addClimbingRose(
  batches: GardenBatches,
  random: Random,
  x: number,
  y: number,
  z: number,
): void {
  const {
    spread: reach,
    leaves,
    blooms,
    bloomRadius,
    ahead,
    leafLean,
    bloomTip,
    bloomRoll,
  } = ROSE_ARCH.climbers;
  for (let i = 0; i < leaves; i += 1) {
    batches.leaves.add(
      place(roseLeaf(1, "square"), {
        rotation: { x: spread(random, leafLean), y: random() * FULL_TURN, z: 0 },
        position: { x: x + spread(random, reach), y: y + spread(random, reach), z },
      }),
    );
  }
  for (let i = 0; i < blooms; i += 1) {
    // A bloom opens along +y: turned a quarter about x it faces out of the arch.
    batches.petals.add(
      place(
        roseBloom({
          radius: between(random, bloomRadius.min, bloomRadius.max),
          color: ROSE_ARCH.bloomColor,
          detail: "square",
          phase: random() * FULL_TURN,
        }),
        {
          rotation: {
            x: Math.PI / 2 + spread(random, bloomTip),
            y: 0,
            z: spread(random, bloomRoll),
          },
          position: { x: x + spread(random, reach), y: y + spread(random, reach), z: z + ahead },
        },
      ),
    );
  }
}

/** The arch's posts (two a side) and its curved top, in painted timber. */
function addFrame(batches: GardenBatches): void {
  const { postSize, height, pieces, depth, color } = ROSE_ARCH;
  for (const side of [-1, 1] as const) {
    for (const dz of [-depth / 2, depth / 2]) {
      batches.flat.add(
        block({
          size: { x: postSize, y: height, z: postSize },
          at: { x: archPostX(side), y: height / 2, z: ROSE_ARCH.z + dz },
          surface: null,
          color,
          omit: ["ny"],
        }),
      );
    }
  }
  for (let i = 0; i < pieces; i += 1) {
    const a = archCurve(i / pieces);
    const b = archCurve((i + 1) / pieces);
    for (const dz of [-depth / 2, depth / 2]) {
      batches.flat.add(
        bar(
          { x: a.x, y: a.y, z: ROSE_ARCH.z + dz },
          { x: b.x, y: b.y, z: ROSE_ARCH.z + dz },
          postSize,
          color,
          false,
        ),
      );
    }
  }
}

/** The curved top of the arch: its middle line at `t` (0 over the west post, 1 over the east one). */
function archCurve(t: number): { x: number; y: number } {
  const west = archPostX(-1);
  const east = archPostX(1);
  return {
    x: west + t * (east - west),
    y: ROSE_ARCH.height + Math.sin(t * Math.PI) * ROSE_ARCH.rise,
  };
}

/** The climbing roses along the posts and over the top (one random sequence, in this order). */
function addClimbers(batches: GardenBatches): void {
  const { height, climbers } = ROSE_ARCH;
  const random = mulberry32(ROSE_ARCH.seed);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < climbers.perPost; i += 1) {
      addClimbingRose(
        batches,
        random,
        archPostX(side),
        ((i + 1) / (climbers.perPost + 1)) * height,
        ROSE_ARCH.z,
      );
    }
  }
  for (let i = 0; i < climbers.onTop; i += 1) {
    const top = archCurve((i + HALF) / climbers.onTop);
    addClimbingRose(batches, random, top.x, top.y, ROSE_ARCH.z);
  }
}

/** The arch over the south path in two steps: its frame, and the climbing roses wound round it. */
export function archSteps(batches: GardenBatches): (() => void)[] {
  return [() => addFrame(batches), () => addClimbers(batches)];
}
