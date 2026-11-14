import { Group, type BufferGeometry } from "three";

import { CLUTTER, type PropSpot } from "@/config/props";

import { MeshBatch } from "@/three/geometry/batch";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { crateStackParts, flowerBedParts, sackParts, wellParts } from "./parts/plazaProps";
import { block, styled } from "./parts/style";

/**
 * Where each kind of clutter stands (every list is optional). The square uses benches, wells and
 * flower beds; the rooms use barrels, crates, crate stacks and sacks.
 */
export interface ClutterSpots {
  barrels?: readonly PropSpot[];
  crates?: readonly PropSpot[];
  benches?: readonly PropSpot[];
  /** Piles of three crates. */
  stacks?: readonly PropSpot[];
  wells?: readonly PropSpot[];
  beds?: readonly PropSpot[];
  sacks?: readonly PropSpot[];
}

interface ClutterBatches {
  wood: MeshBatch;
  cloth: MeshBatch;
  stone: MeshBatch;
  /** The flower beds' rose bushes: stems and leaves, and petals. */
  leaves: MeshBatch;
  petals: MeshBatch;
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

/** A bench facing +z: seat, two legs and a low back (the garden's benches are these too). */
export function benchParts(): BufferGeometry[] {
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

/**
 * The small clutter as up to three merged static meshes (one draw call each): "wood" holds the
 * barrels, crates, benches and the well frame, "cloth" the sacks, the water and roof of the well and
 * the soil and blossoms of the beds, "stone" the well rings and flower-bed kerbs. There are few
 * of them, so merging beats instancing (no per-instance matrices, a single draw per material).
 */
export function createClutter(spots: ClutterSpots, mats: MaterialSet): Group {
  const batches: ClutterBatches = {
    wood: new MeshBatch(),
    cloth: new MeshBatch(),
    stone: new MeshBatch(),
    leaves: new MeshBatch(),
    petals: new MeshBatch(),
  };
  const matrixOf = (spot: PropSpot) =>
    instanceMatrix({ x: spot.x, y: 0, z: spot.z }, spot.yawDeg, spot.scale);
  const addAll = (list: readonly PropSpot[], parts: (index: number) => BufferGeometry[]) => {
    list.forEach((spot, index) => {
      const matrix = matrixOf(spot);
      for (const part of parts(index)) batches.wood.add(part, matrix);
    });
  };
  addAll(spots.barrels ?? [], barrelParts);
  addAll(spots.crates ?? [], crateParts);
  addAll(spots.benches ?? [], benchParts);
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
    for (const part of parts.leaves) batches.leaves.add(part, matrix);
    for (const part of parts.petals) batches.petals.add(part, matrix);
  });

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
  if (!batches.leaves.isEmpty) {
    group.add(batches.leaves.toMesh("leaves", mats.leaf, { receive: true }));
  }
  if (!batches.petals.isEmpty) {
    group.add(batches.petals.toMesh("petals", mats.petal, { receive: true }));
  }
  return group;
}
