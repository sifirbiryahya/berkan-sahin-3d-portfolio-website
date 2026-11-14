import type { BufferGeometry } from "three";

import {
  BED_ROSE,
  BIRD_BATH,
  GARDEN_HUB,
  ROSE_BEDS,
  ROSE_HEDGE,
  roseBedCenters,
} from "@/config/garden";

import { cylinderGeometry, place } from "@/three/geometry/shapes";

import { roseBushParts } from "../flowers/rose";
import { takeScaled } from "../scatter";
import { block, styled } from "../parts/style";
import type { GardenBatches } from "./batches";
import { spreadOrder } from "./parts";

const HALF = 0.5;

/** The bush spots of a bed (rows by columns), in an order whose prefixes cover the whole bed. */
function bushSpots(): { row: number; column: number }[] {
  const { rows, perRow } = ROSE_BEDS;
  const spots: { row: number; column: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < perRow; column += 1) spots.push({ row, column });
  }
  return spreadOrder(spots);
}

/** One bed's ground: a stone kerb, the soil in it and a hedge block at each corner. */
function addBedGround(
  batches: GardenBatches,
  centre: { x: number; z: number },
  bedIndex: number,
): void {
  const { width, depth, kerbHeight, soil } = ROSE_BEDS;
  batches.stone.add(
    block({
      size: { x: width, y: kerbHeight, z: depth },
      at: { x: centre.x, y: kerbHeight / 2, z: centre.z },
      surface: "stone",
      color: ROSE_BEDS.stone,
      omit: ["ny"],
    }),
  );
  batches.flat.add(
    block({
      size: { x: width * soil.x, y: soil.thickness, z: depth * soil.z },
      at: { x: centre.x, y: kerbHeight + soil.thickness / 2, z: centre.z },
      surface: null,
      color: ROSE_BEDS.soilColor,
      omit: ["ny"],
    }),
  );
  addHedgeCorners(batches, centre, bedIndex);
}

/** Some of one bed's rose bushes (rows by columns), all of the bed's colour. */
function addBushes(
  batches: GardenBatches,
  centre: { x: number; z: number },
  bedIndex: number,
  spots: readonly { row: number; column: number }[],
): void {
  const { width, depth, kerbHeight, rows, perRow, colors, bushSpread } = ROSE_BEDS;
  const bloom = colors[bedIndex % colors.length];
  if (bloom === undefined) throw new Error("ROSE_BEDS has no colours");
  for (const { row, column } of spots) {
    const x = centre.x + ((column + HALF) / perRow - HALF) * width * bushSpread.x;
    const z = centre.z + ((row + HALF) / rows - HALF) * depth * bushSpread.z;
    const { leaves, blossoms } = roseBushParts(
      ROSE_BEDS.seed + bedIndex * rows * perRow + row * perRow + column,
      bloom,
      "square",
      BED_ROSE.scale,
    );
    const lift = { position: { x, y: kerbHeight, z } };
    for (const part of leaves) batches.leaves.add(place(part, lift));
    for (const part of blossoms) batches.petals.add(place(part, lift));
  }
}

/** A clipped hedge block at each corner of a bed: a block with a smaller, bevelled one on top. */
function addHedgeCorners(
  batches: GardenBatches,
  centre: { x: number; z: number },
  bedIndex: number,
): void {
  const { size, height, bevel, colors } = ROSE_HEDGE;
  let corner = 0;
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      const color = colors[(bedIndex + corner) % colors.length];
      if (color === undefined) throw new Error("ROSE_HEDGE has no colours");
      const x = centre.x + (dx * ROSE_BEDS.width) / 2;
      const z = centre.z + (dz * ROSE_BEDS.depth) / 2;
      const body = height - bevel.height;
      batches.canopy.add(
        block({
          size: { x: size, y: body, z: size },
          at: { x, y: body / 2, z },
          surface: null,
          color,
          omit: ["ny"],
        }),
      );
      batches.canopy.add(
        block({
          size: { x: size - bevel.inset * 2, y: bevel.height, z: size - bevel.inset * 2 },
          at: { x, y: body + bevel.height / 2, z },
          surface: null,
          color,
          omit: ["ny"],
        }),
      );
      corner += 1;
    }
  }
}

/** A stone bird bath with water in its bowl, in the middle of the plaza. */
function addBirdBath(batches: GardenBatches): void {
  const { base, pillar, bowl, water, segments } = BIRD_BATH;
  const stone = (geometry: BufferGeometry, y: number) =>
    batches.stone.add(
      styled(
        place(geometry, { position: { x: GARDEN_HUB.x, y, z: GARDEN_HUB.z } }),
        "stone",
        BIRD_BATH.stone,
      ),
    );
  stone(cylinderGeometry(base.radius, base.radius, base.height, segments), 0);
  stone(cylinderGeometry(pillar.radius, pillar.radius, pillar.height, segments), base.height);
  const bowlY = base.height + pillar.height;
  stone(cylinderGeometry(bowl.radiusTop, bowl.radiusBottom, bowl.height, segments), bowlY);
  batches.flat.add(
    styled(
      place(cylinderGeometry(water.radius, water.radius, water.thickness, segments), {
        position: { x: GARDEN_HUB.x, y: bowlY + bowl.height + water.lift, z: GARDEN_HUB.z },
      }),
      null,
      water.color,
    ),
  );
}

/**
 * The rose garden in the middle of the plaza in steps (the roses are the costly part): per bed its
 * ground and the first half of its bushes, then the other half; and the bird bath. The thinned
 * tiers keep the bushes at the front of the spread order.
 */
export function roseGardenSteps(batches: GardenBatches, foliageScale: number): (() => void)[] {
  const spots = () => takeScaled(bushSpots(), foliageScale);
  const half = () => Math.ceil(spots().length * HALF);
  return [
    ...roseBedCenters().flatMap((centre, index) => [
      () => {
        addBedGround(batches, centre, index);
        addBushes(batches, centre, index, spots().slice(0, half()));
      },
      () => addBushes(batches, centre, index, spots().slice(half())),
    ]),
    () => addBirdBath(batches),
  ];
}
