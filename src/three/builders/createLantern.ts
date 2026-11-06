import { Group, Matrix4 } from "three";

import { BUILDER_COLORS, HOUSE } from "@/config/builders";
import { LANTERN } from "@/config/props";

import { prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { coneGeometry, cylinderGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "./parts/style";

export interface LanternBatches {
  stone: MeshBatch;
  timber: MeshBatch;
  glass: MeshBatch;
}

/** The pointed cap, its foot at height `y` (in the lantern's own frame). */
export function addCap(batches: LanternBatches, y: number, matrix?: Matrix4): void {
  const { radius, height, segments } = LANTERN.cap;
  const cone = place(coneGeometry(radius, height, segments), { position: { x: 0, y, z: 0 } });
  batches.timber.add(styled(prepare(cone), "timber", BUILDER_COLORS.lanternMetal), matrix);
}

/** The glowing lamp, its foot at height `y`. */
export function addLamp(batches: LanternBatches, y: number, matrix?: Matrix4): void {
  const { size, height } = LANTERN.lamp;
  batches.glass.add(
    block({
      size: { x: size, y: height, z: size },
      at: { x: 0, y: y + height / 2, z: 0 },
      surface: null,
      color: BUILDER_COLORS.glow,
      omit: ["ny"],
    }),
    matrix,
  );
}

/** A lantern on a post: stone foot, slim iron post, glowing lamp, pointed cap. Standing on y = 0. */
export function addPostLantern(batches: LanternBatches, matrix?: Matrix4): void {
  const { base, post, lamp } = LANTERN;
  batches.stone.add(
    block({
      size: { x: base.size, y: base.height, z: base.size },
      at: { x: 0, y: base.height / 2, z: 0 },
      surface: "stone",
      color: BUILDER_COLORS.lanternMetal,
      omit: ["ny"],
    }),
    matrix,
  );
  const pole = place(cylinderGeometry(post.radius, post.radius, post.height, post.segments), {
    position: { x: 0, y: base.height, z: 0 },
  });
  batches.timber.add(styled(prepare(pole), "timber", BUILDER_COLORS.lanternMetal), matrix);

  const lampFoot = base.height + post.height;
  addLamp(batches, lampFoot, matrix);
  addCap(batches, lampFoot + lamp.height, matrix);
}

/**
 * A lantern hanging from a short arm: the arm points along +z (out of a wall) and the lamp hangs at
 * its end. `matrix` places it on the wall; merged into a house it adds no draw call.
 */
export function addHangingLantern(batches: LanternBatches, matrix: Matrix4): void {
  const { armLength, armSize } = HOUSE.wallLantern;
  batches.timber.add(
    block({
      size: { x: armSize, y: armSize, z: armLength },
      at: { x: 0, y: 0, z: armLength / 2 },
      surface: "timber",
      color: BUILDER_COLORS.lanternMetal,
    }),
    matrix,
  );
  const hanging = new Matrix4()
    .makeTranslation(0, -LANTERN.lamp.height, armLength)
    .premultiply(matrix);
  addLamp(batches, 0, hanging);
  addCap(batches, LANTERN.lamp.height, hanging);
}

/** Prototype of the post lantern (instanced across the square): meshes stone, timber, glass. */
export function createLantern(mats: MaterialSet): Group {
  const batches: LanternBatches = {
    stone: new MeshBatch(),
    timber: new MeshBatch(),
    glass: new MeshBatch(),
  };
  addPostLantern(batches);

  const group = new Group();
  group.name = "lantern";
  group.add(
    batches.stone.toMesh("stone", mats.stone, { cast: true }),
    batches.timber.toMesh("timber", mats.timber, { cast: true }),
    batches.glass.toMesh("glass", mats.glass),
  );
  return group;
}
