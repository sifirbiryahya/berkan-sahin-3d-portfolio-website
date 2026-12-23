import { Group } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import type { RoseDetail } from "@/config/flowers";
import { PLANTER } from "@/config/props";

import { MeshBatch } from "@/three/geometry/batch";
import { cylinderGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { roseBushParts } from "./flowers/rose";
import { styled } from "./parts/style";

/**
 * A terracotta pot with a lip, soil and a rose bush growing in it (meshes "pot", "foliage" and
 * "blossoms"): instanced on the square, built once per plant in a room (`detail` "room", finer).
 * The roses are white in the mesh and tinted per instance (`PLANTER.tints`) or repainted per room
 * plant. `light`: the low tier's, with fewer sides and stems.
 */
export function createPlanter(
  seed: number,
  mats: MaterialSet,
  detail: RoseDetail = "square",
  light = false,
): Group {
  const { pot, soil, rose } = PLANTER;
  const segments = light ? PLANTER.light.segments : pot.segments;

  const potBatch = new MeshBatch()
    .add(
      styled(
        cylinderGeometry(pot.radiusTop, pot.radiusBottom, pot.height, segments),
        "roof",
        BUILDER_COLORS.terracotta,
      ),
    )
    // The lip round the rim.
    .add(
      styled(
        place(
          cylinderGeometry(pot.radiusTop + pot.rim, pot.radiusTop + pot.rim, pot.rim * 2, segments),
          { position: { x: 0, y: pot.height - pot.rim * 2, z: 0 } },
        ),
        "roof",
        BUILDER_COLORS.terracotta,
      ),
    )
    .add(
      styled(
        place(cylinderGeometry(pot.radiusTop, pot.radiusTop, soil.below, segments), {
          position: { x: 0, y: pot.height - soil.below * 2, z: 0 },
        }),
        null,
        soil.color,
      ),
    );

  const { leaves, blossoms } = roseBushParts(
    seed,
    BUILDER_COLORS.white,
    detail,
    rose.scale,
    light ? PLANTER.light.stems : rose.stems,
  );
  const lift = { position: { x: 0, y: pot.height - soil.below, z: 0 } };
  const foliage = new MeshBatch();
  for (const part of leaves) foliage.add(place(part, lift));
  const flowers = new MeshBatch();
  for (const part of blossoms) flowers.add(place(part, lift));

  const group = new Group();
  group.name = "planter";
  group.add(
    potBatch.toMesh("pot", mats.roof, { cast: true, receive: true }),
    foliage.toMesh("foliage", mats.leaf, { receive: true }),
    flowers.toMesh("blossoms", mats.petal),
  );
  return group;
}
