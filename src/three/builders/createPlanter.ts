import { Color, Group } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { PLANTER } from "@/config/props";

import { paint, paintBy } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { between, mulberry32, spread } from "@/three/geometry/rng";
import {
  cylinderGeometry,
  icosphereGeometry,
  jitterVertices,
  place,
} from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { styled } from "./parts/style";

const FLOWER_DETAIL = 0;

/** A terracotta pot with a bush and a few flowers (meshes "pot" and "foliage"); instanced. */
export function createPlanter(seed: number, mats: MaterialSet): Group {
  const random = mulberry32(seed);
  const { pot, bush, flower } = PLANTER;

  const potBatch = new MeshBatch().add(
    styled(
      cylinderGeometry(pot.radiusTop, pot.radiusBottom, pot.height, pot.segments),
      "roof",
      BUILDER_COLORS.terracotta,
    ),
  );

  const foliage = new MeshBatch();
  const bushGeometry = jitterVertices(
    icosphereGeometry(bush.radius, bush.detail),
    bush.jitter,
    random,
  );
  place(bushGeometry, { position: { x: 0, y: bush.y, z: 0 } });
  const dark = new Color(BUILDER_COLORS.foliageDark);
  const light = new Color(BUILDER_COLORS.foliageLight);
  foliage.add(
    paintBy(bushGeometry, (position, out) =>
      out.lerpColors(
        dark,
        light,
        Math.min(1, Math.max(0, (position.y - bush.y) / bush.radius + 1 / 2)),
      ),
    ),
  );

  for (let i = 0; i < flower.count; i += 1) {
    const angle = between(random, 0, Math.PI * 2);
    const reach = flower.spread * random();
    const blossom = place(icosphereGeometry(flower.radius, FLOWER_DETAIL), {
      position: {
        x: Math.cos(angle) * reach,
        y: bush.y + bush.radius + spread(random, flower.radius),
        z: Math.sin(angle) * reach,
      },
    });
    const color = flower.colors[i % flower.colors.length] ?? BUILDER_COLORS.white;
    foliage.add(paint(blossom, color));
  }

  const group = new Group();
  group.name = "planter";
  group.add(
    potBatch.toMesh("pot", mats.roof, { cast: true, receive: true }),
    foliage.toMesh("foliage", mats.foliage, { receive: true }),
  );
  return group;
}
