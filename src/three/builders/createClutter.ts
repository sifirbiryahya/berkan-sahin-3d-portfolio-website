import { Group, type BufferGeometry } from "three";

import { CLUTTER, type PropSpot } from "@/config/props";

import { MeshBatch } from "@/three/geometry/batch";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { boxGeometry, cylinderGeometry, icosphereGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { crateStackParts, flowerBedParts, sackParts, wellParts } from "./parts/plazaProps";
import { block, styled } from "./parts/style";

const GOODS_DETAIL = 0;
/** Thickness of one awning stripe. */
const AWNING_THICKNESS = 0.05;

export interface ClutterSpots {
  barrels: readonly PropSpot[];
  crates: readonly PropSpot[];
  benches: readonly PropSpot[];
  stalls: readonly PropSpot[];
  /** Piles of three crates, wells, flower beds and sacks (the foreground dressing). */
  stacks?: readonly PropSpot[];
  wells?: readonly PropSpot[];
  beds?: readonly PropSpot[];
  sacks?: readonly PropSpot[];
}

interface ClutterBatches {
  wood: MeshBatch;
  cloth: MeshBatch;
  stone: MeshBatch;
}

/** A barrel standing on y = 0: staves and two iron hoops. */
function barrelParts(): BufferGeometry[] {
  const { radiusTop, radiusBottom, height, segments, hoops, hoopGrow, hoopHeight, wood, iron } =
    CLUTTER.barrel;
  const radiusAt = (y: number) => radiusBottom + ((radiusTop - radiusBottom) * y) / height;
  const parts = [
    styled(cylinderGeometry(radiusTop, radiusBottom, height, segments), "timber", wood),
  ];
  for (const y of hoops) {
    const radius = radiusAt(y) + hoopGrow;
    parts.push(
      styled(
        place(cylinderGeometry(radius, radius, hoopHeight, segments), {
          position: { x: 0, y, z: 0 },
        }),
        "timber",
        iron,
      ),
    );
  }
  return parts;
}

/** A crate standing on y = 0: a box with two darker slats around it. */
function crateParts(): BufferGeometry[] {
  const { size, wood, slat, slatSize } = CLUTTER.crate;
  const parts = [
    block({
      size: { x: size, y: size, z: size },
      at: { x: 0, y: size / 2, z: 0 },
      surface: "timber",
      color: wood,
      omit: ["ny"],
    }),
  ];
  for (const y of [slatSize, size - slatSize]) {
    parts.push(
      block({
        size: { x: size + slatSize, y: slatSize * 2, z: size + slatSize },
        at: { x: 0, y, z: 0 },
        surface: "timber",
        color: slat,
        omit: ["ny", "py"],
      }),
    );
  }
  return parts;
}

/** A bench facing +z: seat, two legs and a low back. */
function benchParts(): BufferGeometry[] {
  const { length, seatHeight, seatDepth, seatThickness, legSize, backHeight, wood, leg } =
    CLUTTER.bench;
  const parts = [
    block({
      size: { x: length, y: seatThickness, z: seatDepth },
      at: { x: 0, y: seatHeight, z: 0 },
      surface: "timber",
      color: wood,
    }),
    block({
      size: { x: length, y: backHeight, z: seatThickness },
      at: { x: 0, y: seatHeight + backHeight / 2, z: -seatDepth / 2 + seatThickness / 2 },
      surface: "timber",
      color: wood,
      omit: ["ny"],
    }),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      block({
        size: { x: legSize, y: seatHeight, z: seatDepth },
        at: { x: side * (length / 2 - legSize), y: seatHeight / 2, z: 0 },
        surface: "timber",
        color: leg,
        omit: ["ny", "py"],
      }),
    );
  }
  return parts;
}

/** A market stall facing +z: four posts, a counter with goods and a striped sloping awning. */
function addStall(batches: ClutterBatches, matrix: ReturnType<typeof instanceMatrix>): void {
  const { width, depth, postSize, postHeight, counterHeight, counterDepth, wood, goods } =
    CLUTTER.stall;
  const { awningRise, awningOverhang, stripes, stripeColors } = CLUTTER.stall;
  const add = (batch: MeshBatch, geometry: BufferGeometry) => batch.add(geometry, matrix);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(
        batches.wood,
        block({
          size: { x: postSize, y: postHeight, z: postSize },
          at: {
            x: (sx * (width - postSize)) / 2,
            y: postHeight / 2,
            z: (sz * (depth - postSize)) / 2,
          },
          surface: "timber",
          color: wood,
          omit: ["ny"],
        }),
      );
    }
  }
  const counterZ = (depth - counterDepth) / 2;
  add(
    batches.wood,
    block({
      size: { x: width, y: counterHeight, z: counterDepth },
      at: { x: 0, y: counterHeight / 2, z: counterZ },
      surface: "timber",
      color: wood,
      omit: ["ny"],
    }),
  );
  for (let i = 0; i < goods.count; i += 1) {
    const u = (i + 1 / 2) / goods.count - 1 / 2;
    add(
      batches.cloth,
      styledGoods(u * (width - goods.radius * 2), counterHeight + goods.radius / 2, counterZ, i),
    );
  }

  // Stripes run from the front (low) to the back (high); they tilt about x.
  const run = depth + awningOverhang * 2;
  const slope = Math.atan2(awningRise, run);
  const stripeWidth = width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    const slab = boxGeometry({
      x: stripeWidth,
      y: AWNING_THICKNESS,
      z: Math.hypot(run, awningRise),
    });
    place(slab, {
      position: {
        x: (i + 1 / 2) * stripeWidth - width / 2,
        y: postHeight + awningRise / 2,
        z: 0,
      },
      rotation: { x: slope, y: 0, z: 0 },
    });
    add(
      batches.cloth,
      styled(slab, null, stripeColors[i % stripeColors.length] ?? stripeColors[0]),
    );
  }
}

function styledGoods(x: number, y: number, z: number, index: number): BufferGeometry {
  const { goods } = CLUTTER.stall;
  const sphere = place(icosphereGeometry(goods.radius, GOODS_DETAIL), { position: { x, y, z } });
  return styled(sphere, null, goods.colors[index % goods.colors.length] ?? goods.colors[0]);
}

/**
 * The small clutter of the square as three merged static meshes (one draw call each): "wood" holds
 * the barrels, crates, benches and the stall and well frames, "cloth" the awnings, goods, soil and
 * blossoms, "stone" the well rings and flower-bed kerbs. There are few of them, so merging beats
 * instancing (no per-instance matrices, a single draw per material).
 */
export function createClutter(spots: ClutterSpots, mats: MaterialSet): Group {
  const batches: ClutterBatches = {
    wood: new MeshBatch(),
    cloth: new MeshBatch(),
    stone: new MeshBatch(),
  };
  const matrixOf = (spot: PropSpot) =>
    instanceMatrix({ x: spot.x, y: 0, z: spot.z }, spot.yawDeg, spot.scale);
  const addAll = (list: readonly PropSpot[], parts: (index: number) => BufferGeometry[]) => {
    list.forEach((spot, index) => {
      const matrix = matrixOf(spot);
      for (const part of parts(index)) batches.wood.add(part, matrix);
    });
  };
  addAll(spots.barrels, barrelParts);
  addAll(spots.crates, crateParts);
  addAll(spots.benches, benchParts);
  addAll(spots.stacks ?? [], () => crateStackParts(crateParts));
  spots.sacks?.forEach((spot, index) => {
    const matrix = matrixOf(spot);
    for (const part of sackParts(index)) batches.cloth.add(part, matrix);
  });
  spots.wells?.forEach((spot) => {
    const matrix = matrixOf(spot);
    const parts = wellParts();
    for (const part of parts.wood) batches.wood.add(part, matrix);
    for (const part of parts.cloth) batches.cloth.add(part, matrix);
    for (const part of parts.stone) batches.stone.add(part, matrix);
  });
  spots.beds?.forEach((spot, index) => {
    const matrix = matrixOf(spot);
    const parts = flowerBedParts(index);
    for (const part of parts.cloth) batches.cloth.add(part, matrix);
    for (const part of parts.stone) batches.stone.add(part, matrix);
  });
  for (const spot of spots.stalls) {
    addStall(batches, instanceMatrix({ x: spot.x, y: 0, z: spot.z }, spot.yawDeg, spot.scale));
  }

  const group = new Group();
  group.name = "clutter";
  if (!batches.wood.isEmpty) {
    group.add(batches.wood.toMesh("wood", mats.timber, { cast: true, receive: true }));
  }
  if (!batches.cloth.isEmpty) {
    group.add(batches.cloth.toMesh("cloth", mats.flat, { cast: true, receive: true }));
  }
  if (!batches.stone.isEmpty) {
    group.add(batches.stone.toMesh("stone", mats.stone, { cast: true, receive: true }));
  }
  return group;
}
