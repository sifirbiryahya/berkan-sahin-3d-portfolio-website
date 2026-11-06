import { Color, Group, type BufferGeometry } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { FAR_TREE } from "@/config/flora";
import { TREE, type TreeKind } from "@/config/props";

import { paintBy } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { mulberry32 } from "@/three/geometry/rng";
import {
  coneGeometry,
  cylinderGeometry,
  icosphereGeometry,
  jitterVertices,
  place,
} from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { styled } from "./parts/style";

export interface TreeOptions {
  kind: TreeKind;
  seed: number;
}

/** Colour a crown from dark at the bottom to light at the tips (`low` and `high` are heights). */
function shade(geometry: BufferGeometry, dark: string, light: string, low: number, high: number) {
  const from = new Color(dark);
  const to = new Color(light);
  return paintBy(geometry, (position, out) =>
    out.lerpColors(from, to, Math.min(1, Math.max(0, (position.y - low) / (high - low)))),
  );
}

function roundCrown(random: () => number): BufferGeometry[] {
  const { blobs, detail, jitter } = TREE.round;
  const low = Math.min(...blobs.map((blob) => blob.y - blob.radius));
  const high = Math.max(...blobs.map((blob) => blob.y + blob.radius));
  return blobs.map((blob) => {
    const sphere = jitterVertices(icosphereGeometry(blob.radius, detail), jitter, random);
    place(sphere, { position: { x: blob.x, y: blob.y, z: blob.z } });
    return shade(sphere, BUILDER_COLORS.foliageDark, BUILDER_COLORS.foliageLight, low, high);
  });
}

function cypressCrown(): BufferGeometry[] {
  const { cones, segments } = TREE.cypress;
  const low = Math.min(...cones.map((cone) => cone.baseY));
  const high = Math.max(...cones.map((cone) => cone.baseY + cone.height));
  return cones.map((cone) => {
    const geometry = place(coneGeometry(cone.radius, cone.height, segments), {
      position: { x: 0, y: cone.baseY, z: 0 },
    });
    return shade(geometry, BUILDER_COLORS.cypress, BUILDER_COLORS.cypressLight, low, high);
  });
}

function pineCrown(): BufferGeometry[] {
  const { tiers, segments } = TREE.pine;
  const low = Math.min(...tiers.map((tier) => tier.baseY));
  const high = Math.max(...tiers.map((tier) => tier.baseY + tier.height));
  return tiers.map((tier) => {
    const geometry = place(coneGeometry(tier.radius, tier.height, segments), {
      position: { x: 0, y: tier.baseY, z: 0 },
    });
    return shade(geometry, BUILDER_COLORS.pine, BUILDER_COLORS.pineLight, low, high);
  });
}

/**
 * A low-poly tree prototype (meshes "trunk" and "foliage"); instanced across the square, so the
 * whole forest costs two draw calls per kind. "round" is a lumpy crown, "cypress" a tall cone.
 */
export function createTree(options: TreeOptions, mats: MaterialSet): Group {
  const random = mulberry32(options.seed);
  const { radiusTop, radiusBottom, height, segments } = TREE.trunk;
  const trunk = new MeshBatch().add(
    styled(
      cylinderGeometry(radiusTop, radiusBottom, height, segments),
      "timber",
      BUILDER_COLORS.trunk,
    ),
  );
  const foliage = new MeshBatch();
  const crown = {
    round: () => roundCrown(random),
    cypress: cypressCrown,
    pine: pineCrown,
  }[options.kind];
  for (const part of crown()) {
    foliage.add(part);
  }

  const group = new Group();
  group.name = `tree:${options.kind}`;
  group.add(
    trunk.toMesh("trunk", mats.timber, { cast: true }),
    foliage.toMesh("foliage", mats.foliage, { cast: true, receive: true }),
  );
  return group;
}

/**
 * A cheap tree for the far forests (one crown, a stub of a trunk, never casts a shadow): about a
 * tenth of the triangles of a near tree. Meshes "trunk" and "foliage".
 */
export function createFarTree(kind: "round" | "pine", seed: number, mats: MaterialSet): Group {
  const { trunk } = FAR_TREE.round;
  const stub = new MeshBatch().add(
    styled(
      cylinderGeometry(trunk.radius, trunk.radius, trunk.height, trunk.segments),
      null,
      BUILDER_COLORS.trunk,
    ),
  );
  const foliage = new MeshBatch();
  if (kind === "round") {
    const { radius, y, detail, jitter } = FAR_TREE.round;
    const sphere = jitterVertices(icosphereGeometry(radius, detail), jitter, mulberry32(seed));
    place(sphere, { position: { x: 0, y, z: 0 } });
    foliage.add(
      shade(
        sphere,
        BUILDER_COLORS.foliageDark,
        BUILDER_COLORS.foliageLight,
        y - radius,
        y + radius,
      ),
    );
  } else {
    const { tiers, segments } = FAR_TREE.pine;
    const low = Math.min(...tiers.map((tier) => tier.baseY));
    const high = Math.max(...tiers.map((tier) => tier.baseY + tier.height));
    for (const tier of tiers) {
      const cone = place(coneGeometry(tier.radius, tier.height, segments), {
        position: { x: 0, y: tier.baseY, z: 0 },
      });
      foliage.add(shade(cone, BUILDER_COLORS.pine, BUILDER_COLORS.pineLight, low, high));
    }
  }
  const group = new Group();
  group.name = `far-tree:${kind}`;
  group.add(stub.toMesh("trunk", mats.flat), foliage.toMesh("foliage", mats.foliage));
  return group;
}
