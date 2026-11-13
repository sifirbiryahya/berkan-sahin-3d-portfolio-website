import { Color, Group } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { BUSH } from "@/config/props";

import { paintBy } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { between, mulberry32, spread } from "@/three/geometry/rng";
import { icosphereGeometry, jitterVertices, place } from "@/three/geometry/shapes";
import { roseBloom } from "./flowers/rose";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

/** Lumps after the first are plain icosahedra too (the biggest lump keeps the subdivision). */
const SMALL_LUMP_DETAIL = 0;

/**
 * A bush (meshes "foliage" and, for `flowering`, "blossoms"): a few jittered lumps shaded from dark
 * at the foot to light on top. The blossoms are roses (config/flowers.ts), white in the mesh and
 * tinted per instance, so one prototype blooms in several colours. Instanced across the square.
 */
export function createBush(seed: number, flowering: boolean, mats: MaterialSet): Group {
  const random = mulberry32(seed);
  const { lumps, detail, jitter, flowers } = BUSH;
  const dark = new Color(BUILDER_COLORS.foliageDark);
  const light = new Color(BUILDER_COLORS.foliageLight);
  const top = Math.max(...lumps.map((lump) => lump.y + lump.radius));

  const foliage = new MeshBatch();
  lumps.forEach((lump, index) => {
    const sphere = jitterVertices(
      icosphereGeometry(lump.radius, index === 0 ? detail : SMALL_LUMP_DETAIL),
      jitter,
      random,
    );
    place(sphere, { position: { x: lump.x, y: lump.y, z: lump.z } });
    foliage.add(
      paintBy(sphere, (position, out) =>
        out.lerpColors(dark, light, Math.min(1, Math.max(0, position.y / top))),
      ),
    );
  });

  const group = new Group();
  group.name = flowering ? "flower-bush" : "bush";
  group.add(foliage.toMesh("foliage", mats.foliage, { receive: true }));

  if (flowering) {
    const blossoms = new MeshBatch();
    const main = lumps[0];
    for (let i = 0; i < flowers.count; i += 1) {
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
