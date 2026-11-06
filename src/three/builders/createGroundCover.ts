import { Color, Group } from "three";

import { BUILDER_COLORS } from "@/config/builders";
import { GROUND_COVER } from "@/config/flora";

import { paint, paintBy } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { between, mulberry32 } from "@/three/geometry/rng";
import { cylinderGeometry, icosphereGeometry, place } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

const HEAD_DETAIL = 0;
const TUFT_SEED = 5;

/**
 * A grass tuft (mesh "tuft"): a few thin pyramids leaning outwards, dark at the root and bright
 * at the tip. Instanced by the hundred, so it stays at a handful of triangles.
 */
export function createTuft(mats: MaterialSet): Group {
  const { blades } = GROUND_COVER.tufts;
  const random = mulberry32(TUFT_SEED);
  const root = new Color(BUILDER_COLORS.grass);
  const tip = new Color(BUILDER_COLORS.grassTip);
  const batch = new MeshBatch();
  for (let i = 0; i < blades.count; i += 1) {
    const angle = (i / blades.count) * Math.PI * 2 + between(random, 0, 1);
    const height = blades.height * (1 + between(random, -blades.heightJitter, blades.heightJitter));
    const blade = cylinderGeometry(0, blades.radius, height, blades.segments, true);
    place(blade, {
      position: { x: Math.cos(angle) * blades.spread, y: 0, z: Math.sin(angle) * blades.spread },
      // Leaning away from the middle of the tuft.
      rotation: { x: Math.sin(angle) * blades.spread, y: 0, z: -Math.cos(angle) * blades.spread },
    });
    batch.add(
      paintBy(blade, (position, out) =>
        out.lerpColors(root, tip, Math.min(1, Math.max(0, position.y / blades.height))),
      ),
    );
  }
  const group = new Group();
  group.name = "tuft";
  group.add(batch.toMesh("tuft", mats.foliage, { receive: true }));
  return group;
}

/** A wild flower: a green stem ("stems") and a white head that is tinted per instance ("heads"). */
export function createWildflower(mats: MaterialSet): Group {
  const { head, stem, stemColor } = GROUND_COVER.flowers;
  const stems = new MeshBatch().add(
    paint(cylinderGeometry(stem.radius, stem.radius, stem.height, stem.segments, true), stemColor),
  );
  const heads = new MeshBatch().add(
    paint(
      place(icosphereGeometry(head.radius, HEAD_DETAIL), {
        position: { x: 0, y: head.y, z: 0 },
        scale: { x: 1, y: 0.6, z: 1 },
      }),
      BUILDER_COLORS.white,
    ),
  );
  const group = new Group();
  group.name = "wildflower";
  group.add(stems.toMesh("stems", mats.flat), heads.toMesh("heads", mats.flat));
  return group;
}
