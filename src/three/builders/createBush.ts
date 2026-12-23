import { Group, Vector3 } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { MODEL_BODY_PART, SQUARE_MODELS } from "@/config/models";
import { BUSH } from "@/config/props";

import { MeshBatch } from "@/three/geometry/batch";
import { between, mulberry32, spread } from "@/three/geometry/rng";
import { place } from "@/three/geometry/shapes";
import { roseBloom } from "./flowers/rose";
import { smoothBlob } from "./trees/crown";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

/** Lumps after the first are plain icosahedra too (the biggest lump keeps the subdivision). */

/**
 * A bush (meshes "foliage" and, for `flowering`, "blossoms"): a few jittered lumps shaded from dark
 * at the foot to light on top. The blossoms are roses (config/flowers.ts), white in the mesh and
 * tinted per instance, so one prototype blooms in several colours. Instanced across the square.
 * `light`: the low tier's, with fewer roses.
 */
export function createBush(
  seed: number,
  flowering: boolean,
  mats: MaterialSet,
  models?: ModelSet,
  light = false,
): Group {
  const random = mulberry32(seed);
  const { lumps, flowers } = BUSH;
  const top = Math.max(...lumps.map((lump) => lump.y + lump.radius));

  const foliage = new MeshBatch();
  const modelId = flowering ? SQUARE_MODELS.flowerBush : SQUARE_MODELS.bush;
  if (models?.has(modelId)) {
    // The baked bush model (docs/adr/0021) takes the lumps' place; the roses sit on top of it.
    foliage.add(models.geometryOf(modelId, MODEL_BODY_PART));
  } else {
    // Smooth, softly lumpy masses like the tree crowns (docs/adr/0017).
    const colors = {
      dark: BUILDER_COLORS.foliageDark,
      light: BUILDER_COLORS.foliageLight,
      low: 0,
      high: top,
    };
    for (const lump of lumps) {
      foliage.add(
        smoothBlob(
          lump.radius,
          BUSH.smoothDetail,
          random,
          colors,
          new Vector3(lump.x, lump.y, lump.z),
        ),
      );
    }
  }

  const group = new Group();
  group.name = flowering ? "flower-bush" : "bush";
  group.add(foliage.toMesh("foliage", mats.canopy, { receive: true }));

  if (flowering) {
    const blossoms = new MeshBatch();
    const main = lumps[0];
    const count = light ? BUSH.lightFlowerCount : flowers.count;
    for (let i = 0; i < count; i += 1) {
      const angle = between(random, 0, Math.PI * 2);
      const reach = flowers.spread * Math.sqrt(random());
      const x = Math.cos(angle) * reach;
      const z = Math.sin(angle) * reach;
      // On the surface of the main lump (a flat cap), a little proud of it.
      const height = main
        ? main.y + Math.sqrt(Math.max(0, main.radius ** 2 - (x - main.x) ** 2 - (z - main.z) ** 2))
        : top;
      // Facing out of the bush: tilted from upright towards where it sits.
      const tilt = Math.atan2(reach, main ? main.radius : 1);
      blossoms.add(
        place(
          roseBloom({
            radius: flowers.radius,
            color: BUILDER_COLORS.white,
            detail: "square",
            phase: random() * Math.PI * 2,
          }),
          {
            rotation: { x: 0, y: -angle, z: -tilt },
            position: { x, y: height + spread(random, flowers.radius / 2), z },
          },
        ),
      );
    }
    group.add(blossoms.toMesh("blossoms", mats.petal));
  }
  return group;
}
