import { Color, type Matrix4, type BufferGeometry, type Mesh } from "three";

import { CLOUDS } from "@/config/sky";
import { degToRad } from "@/lib/geometry";

import { paintBy } from "@/three/geometry/attributes";
import { MeshBatch } from "@/three/geometry/batch";
import { clamp01, smoothstep } from "@/three/geometry/math";
import { mulberry32 } from "@/three/geometry/rng";
import { icosphereGeometry, jitterVertices, place, placementMatrix } from "@/three/geometry/shapes";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { cloudLayout, type CloudPuff, type CloudSpec } from "./cloudLayout";

const underside = new Color(CLOUDS.colors.underside);
const middle = new Color(CLOUDS.colors.middle);
const top = new Color(CLOUDS.colors.top);
const sunlit = new Color(CLOUDS.colors.sunlit);

/** One puff: a jittered, flattened icosphere whose lower part is cut flat at the cloud bottom. */
function puffGeometry(puff: CloudPuff, random: () => number): BufferGeometry {
  const geometry = jitterVertices(
    icosphereGeometry(puff.radius, CLOUDS.detail),
    puff.radius * CLOUDS.jitter,
    random,
  );
  place(geometry, {
    position: { x: puff.x, y: puff.y, z: puff.z },
    scale: { x: 1, y: CLOUDS.flatten, z: 1 },
  });
  // Flat bottom: everything below the cloud floor is pressed onto it.
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) {
    if (position.getY(i) < 0) position.setY(i, 0);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** Height of the highest puff top of a cloud (its own frame, after the flattening). */
function cloudTop(spec: CloudSpec): number {
  return Math.max(...spec.puffs.map((puff) => puff.y + puff.radius * CLOUDS.flatten));
}

/**
 * Warm grey-gold underneath, white on top, with a warm tint on the side of each puff that faces the sun.
 * `sunLocal` is the sun's horizontal direction in the cloud's own frame.
 */
function paintPuff(
  geometry: BufferGeometry,
  puff: CloudPuff,
  height: number,
  sunLocal: { x: number; z: number },
): void {
  const { shade } = CLOUDS;
  paintBy(geometry, (position, out) => {
    const level = clamp01(position.y / height);
    out.copy(underside).lerp(middle, smoothstep(0, shade.undersideEnd, level));
    out.lerp(top, smoothstep(shade.undersideEnd, shade.topStart, level));
    // Facing the sun: the vertex lies on that side of the puff's middle.
    const dx = position.x - puff.x;
    const dz = position.z - puff.z;
    const length = Math.hypot(dx, dz) || 1;
    const facing = clamp01((dx * sunLocal.x + dz * sunLocal.z) / length);
    // The tops stay bright white: the warm tint fades out above the underside.
    out.lerp(sunlit, facing * shade.sunlitAmount * (1 - smoothstep(0, shade.topStart, level)));
  });
}

/**
 * The sky's clouds: `count` flat-bottomed clusters of lumpy puffs merged into ONE vertex-coloured
 * mesh ("clouds", the unlit fogged `cloud` material, no shadows, one draw call). The layout is pure
 * and seeded (`cloudLayout`); `sunAngleDeg` (compass degrees: 0 = east, 90 = north) is where the
 * clouds gather and which side of them is tinted warm. The caller owns the geometry (dispose it).
 */
export function createClouds(count: number, mats: MaterialSet, sunAngleDeg: number): Mesh {
  const random = mulberry32(CLOUDS.seed);
  const sunAngle = degToRad(sunAngleDeg);
  // Horizontal direction of the sun on the ground: x = cos, z = -sin (the layout's convention).
  const sunWorld = { x: Math.cos(sunAngle), z: -Math.sin(sunAngle) };
  const batch = new MeshBatch();

  for (const spec of cloudLayout(count, { sunAngleDeg })) {
    const cos = Math.cos(spec.yaw);
    const sin = Math.sin(spec.yaw);
    // World to cloud frame: the inverse of a turn about y by `yaw`.
    const sunLocal = {
      x: sunWorld.x * cos - sunWorld.z * sin,
      z: sunWorld.x * sin + sunWorld.z * cos,
    };
    const height = cloudTop(spec);
    const matrix: Matrix4 = placementMatrix({
      position: { x: spec.x, y: spec.y, z: spec.z },
      rotation: { x: 0, y: spec.yaw, z: 0 },
    });
    for (const puff of spec.puffs) {
      const geometry = puffGeometry(puff, random);
      paintPuff(geometry, puff, height, sunLocal);
      batch.add(geometry, matrix);
    }
  }

  return batch.toMesh("clouds", mats.cloud);
}
