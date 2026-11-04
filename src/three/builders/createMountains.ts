import { Color, Group, type BufferGeometry } from "three";

import { MOUNTAINS } from "@/config/scenery";
import { degToRad, type Vec3 } from "@/lib/geometry";

import { paintBy, prepare } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { between, mulberry32, type Random } from "@/three/geometry/rng";
import { trianglesGeometry } from "@/three/geometry/solid";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

type Ridge = (typeof MOUNTAINS.ridges)[number];

const CENTER: Vec3 = { x: 0, y: 0, z: 0 };

/** One ridge: a jagged wall on an arc around the world, its faces turned towards the plaza. */
function ridgeGeometry(ridge: Ridge, random: Random): BufferGeometry {
  const { segments, arc, bottom } = MOUNTAINS;
  const middle = (ridge.minHeight + ridge.maxHeight) / 2;
  const feet: Vec3[] = [];
  const tops: Vec3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const angle = degToRad(arc.startDeg + ((arc.endDeg - arc.startDeg) * i) / segments);
    const x = Math.cos(angle) * ridge.radius;
    const z = -Math.sin(angle) * ridge.radius;
    // Alternate high peaks and lower saddles.
    const height =
      i % 2 === 0
        ? between(random, middle, ridge.maxHeight)
        : between(random, ridge.minHeight, middle);
    feet.push({ x, y: bottom, z });
    tops.push({ x, y: height, z });
  }

  const triangles: [Vec3, Vec3, Vec3][] = [];
  for (let i = 0; i < segments; i += 1) {
    const [foot, nextFoot, top, nextTop] = [feet[i], feet[i + 1], tops[i], tops[i + 1]];
    if (!foot || !nextFoot || !top || !nextTop) continue;
    triangles.push([foot, nextFoot, top], [nextFoot, nextTop, top]);
  }

  const geometry = prepare(trianglesGeometry(triangles, CENTER, "towards"));
  const haze = new Color(MOUNTAINS.haze);
  const rock = new Color(ridge.color);
  const peak = ridge.maxHeight;
  return paintBy(geometry, (position, out) => {
    const t = Math.min(1, Math.max(0, position.y / peak));
    out.lerpColors(haze, rock, MOUNTAINS.footBlend + (1 - MOUNTAINS.footBlend) * t);
  });
}

/**
 * Three layered mountain ridges on an arc far behind the town, merged into one vertex-coloured
 * mesh ("mountains", unlit material, one draw call). Fog does the atmospheric blending.
 */
export function createMountains(mats: MaterialSet): Group {
  const random = mulberry32(MOUNTAINS.seed);
  const batch = new MeshBatch();
  for (const ridge of MOUNTAINS.ridges) batch.add(ridgeGeometry(ridge, random));

  const group = new Group();
  group.name = "mountains";
  group.add(batch.toMesh("mountains", mats.backdrop));
  return group;
}
