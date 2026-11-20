import { Color, Group, Vector3, type BufferGeometry, type Material } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { FAR_TREE } from "@/config/flora";
import { MODEL_BODY_PART, SQUARE_MODELS } from "@/config/models";
import { CROWN, TREE, type TreeKind } from "@/config/props";

import { paintBy } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { mulberry32, type Random } from "@/three/geometry/rng";
import { cylinderGeometry } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { TRUNK_PART } from "@/three/models/modelParts";
import type { ModelSet } from "@/three/models/modelSet";

import { styled } from "./parts/style";
import { crownLeaves, pineSkirt, smoothBlob } from "./trees/crown";

/** How finely a tree is built: the near trees on the medium and high tiers, or coarser. */
export type TreeDetail = "full" | "light";

export interface TreeOptions {
  kind: TreeKind;
  seed: number;
  /** "light" on the low tier: coarser crowns and no leaves. */
  detail?: TreeDetail;
}

interface Crown {
  body: BufferGeometry[];
  leaves: BufferGeometry | null;
}

/** Lighten the scattered leaves towards the top of the crown (they catch the sky). */
function shadeLeaves(leaves: BufferGeometry, low: number, high: number): BufferGeometry {
  const dark = new Color(CROWN.leafColor.dark);
  const light = new Color(CROWN.leafColor.light);
  return paintBy(leaves, (position, out) =>
    out.lerpColors(dark, light, Math.min(1, Math.max(0, (position.y - low) / (high - low)))),
  );
}

function roundCrown(random: Random, detail: TreeDetail): Crown {
  const { blobs } = TREE.round;
  const low = Math.min(...blobs.map((blob) => blob.y - blob.radius));
  const high = Math.max(...blobs.map((blob) => blob.y + blob.radius));
  const centres = blobs.map((blob) => ({
    center: new Vector3(blob.x, blob.y, blob.z),
    radius: blob.radius,
  }));
  const colors = {
    dark: BUILDER_COLORS.foliageDark,
    light: BUILDER_COLORS.foliageLight,
    low,
    high,
  };
  const body = centres.map(({ center, radius }) =>
    smoothBlob(radius, CROWN.detail[detail], random, colors, center),
  );
  const count = CROWN.leaves[detail];
  const leaves =
    count > 0 ? shadeLeaves(crownLeaves(centres, count, CROWN.leafScale, random), low, high) : null;
  return { body, leaves };
}

function cypressCrown(random: Random, detail: TreeDetail): Crown {
  const { radius, stretch, baseY } = CROWN.cypress;
  const height = radius * stretch * 2;
  const center = new Vector3(0, baseY + height / 2, 0);
  const colors = {
    dark: BUILDER_COLORS.cypress,
    light: BUILDER_COLORS.cypressLight,
    low: baseY,
    high: baseY + height,
  };
  return {
    body: [smoothBlob(radius, CROWN.detail[detail], random, colors, center, stretch)],
    leaves: null,
  };
}

function pineCrown(random: Random, detail: TreeDetail): Crown {
  const { tiers } = TREE.pine;
  const colors = { dark: BUILDER_COLORS.pine, light: BUILDER_COLORS.pineLight };
  const segments = CROWN.pine.segments[detail];
  return {
    body: tiers.map((tier) =>
      pineSkirt(tier.radius, tier.height, tier.baseY, segments, random, colors),
    ),
    leaves: null,
  };
}

/**
 * A tree from a baked model (docs/adr/0021): the trunk and the crown are two parts of the file, so the
 * per-instance tints reach the crown only. Meshes "trunk" (timber) and "foliage" (canopy).
 */
function modelTree(
  name: string,
  id: string,
  trunkMaterial: Material,
  mats: MaterialSet,
  models: ModelSet,
): Group {
  const trunk = new MeshBatch().add(models.geometryOf(id, TRUNK_PART));
  const foliage = new MeshBatch().add(models.geometryOf(id, MODEL_BODY_PART));
  const group = new Group();
  group.name = name;
  group.add(
    trunk.toMesh("trunk", trunkMaterial, { cast: true }),
    foliage.toMesh("foliage", mats.canopy, { cast: true, receive: true }),
  );
  return group;
}

/**
 * A tree prototype (meshes "trunk", "foliage" and, for round trees, "leaves"); instanced across the
 * square, so every kind costs two or three draw calls. "round" is a soft, lumpy crown with leaves
 * over it, "cypress" one tall smooth crown, "pine" drooping tiers (docs/adr/0017). With the baked
 * tree models (`models`, docs/adr/0021) every kind is a trunk and a crown, two draw calls; a model
 * that is missing falls back to the procedural tree.
 */
export function createTree(options: TreeOptions, mats: MaterialSet, models?: ModelSet): Group {
  const modelId = SQUARE_MODELS.tree[options.kind];
  if (models?.has(modelId)) {
    return modelTree(`tree:${options.kind}`, modelId, mats.timber, mats, models);
  }
  const random = mulberry32(options.seed);
  const detail = options.detail ?? "full";
  const { radiusTop, radiusBottom, height, segments } = TREE.trunk;
  const trunk = new MeshBatch().add(
    styled(
      cylinderGeometry(radiusTop, radiusBottom, height, segments),
      "timber",
      BUILDER_COLORS.trunk,
    ),
  );
  const crown = {
    round: roundCrown,
    cypress: cypressCrown,
    pine: pineCrown,
  }[options.kind](random, detail);
  const foliage = new MeshBatch();
  for (const part of crown.body) foliage.add(part);

  const group = new Group();
  group.name = `tree:${options.kind}`;
  group.add(
    trunk.toMesh("trunk", mats.timber, { cast: true }),
    foliage.toMesh("foliage", mats.canopy, { cast: true, receive: true }),
  );
  if (crown.leaves !== null) {
    group.add(new MeshBatch().add(crown.leaves).toMesh("leaves", mats.leaf, { receive: true }));
  }
  return group;
}

/**
 * A cheap tree for the far forests (one smooth crown, a stub of a trunk, never casts a shadow).
 * Meshes "trunk" and "foliage". The baked far-tree models (a few dozen triangles) replace the
 * procedural ones when `models` has them.
 */
export function createFarTree(
  kind: "round" | "pine",
  seed: number,
  mats: MaterialSet,
  models?: ModelSet,
): Group {
  const modelId = SQUARE_MODELS.farTree[kind];
  if (models?.has(modelId)) {
    const tree = modelTree(`far-tree:${kind}`, modelId, mats.flat, mats, models);
    // Far trees never cast a shadow (they would not be inside the shadow frustum anyway).
    for (const mesh of tree.children) mesh.castShadow = false;
    return tree;
  }
  const { trunk } = FAR_TREE.round;
  const random = mulberry32(seed);
  const stub = new MeshBatch().add(
    styled(
      cylinderGeometry(trunk.radius, trunk.radius, trunk.height, trunk.segments),
      null,
      BUILDER_COLORS.trunk,
    ),
  );
  const foliage = new MeshBatch();
  if (kind === "round") {
    const { radius, y } = FAR_TREE.round;
    foliage.add(
      smoothBlob(
        radius,
        CROWN.detail.light,
        random,
        {
          dark: BUILDER_COLORS.foliageDark,
          light: BUILDER_COLORS.foliageLight,
          low: y - radius,
          high: y + radius,
        },
        new Vector3(0, y, 0),
      ),
    );
  } else {
    const colors = { dark: BUILDER_COLORS.pine, light: BUILDER_COLORS.pineLight };
    for (const tier of FAR_TREE.pine.tiers) {
      foliage.add(
        pineSkirt(tier.radius, tier.height, tier.baseY, CROWN.pine.segments.light, random, colors),
      );
    }
  }
  const group = new Group();
  group.name = `far-tree:${kind}`;
  group.add(stub.toMesh("trunk", mats.flat), foliage.toMesh("foliage", mats.canopy));
  return group;
}
