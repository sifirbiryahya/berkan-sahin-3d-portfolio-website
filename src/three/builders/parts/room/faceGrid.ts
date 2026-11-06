import { BufferGeometry, Float32BufferAttribute } from "three";

import type { Vec3 } from "@/lib/geometry";

import { prepare } from "@/three/geometry/attributes";

const VERTEX_SIZE = 3;

export interface GridSpec {
  origin: Vec3;
  /** Directions of the two edges; the face looks along `uDir` x `vDir`. */
  uDir: Vec3;
  vDir: Vec3;
  /** Increasing distances along each edge where the grid has a line (first and last are the ends). */
  uStops: readonly number[];
  vStops: readonly number[];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

/**
 * One flat face cut into a grid of quads (two triangles each, counter-clockwise seen from the side
 * the normal points to). Walls, floor and ceiling are built from these so the baked occlusion has
 * vertices to live on.
 */
export function faceGrid(spec: GridSpec): BufferGeometry {
  const { origin, uDir, vDir, uStops, vStops } = spec;
  const normal = cross(uDir, vDir);
  const at = (u: number, v: number): Vec3 => ({
    x: origin.x + uDir.x * u + vDir.x * v,
    y: origin.y + uDir.y * u + vDir.y * v,
    z: origin.z + uDir.z * u + vDir.z * v,
  });
  const positions: number[] = [];
  for (let i = 0; i + 1 < uStops.length; i += 1) {
    for (let j = 0; j + 1 < vStops.length; j += 1) {
      const u0 = uStops[i] ?? 0;
      const u1 = uStops[i + 1] ?? 0;
      const v0 = vStops[j] ?? 0;
      const v1 = vStops[j + 1] ?? 0;
      const [p00, p10, p11, p01] = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
      for (const p of [p00, p10, p11, p00, p11, p01]) positions.push(p.x, p.y, p.z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, VERTEX_SIZE));
  const normals: number[] = [];
  for (let i = 0; i < positions.length / VERTEX_SIZE; i += 1) {
    normals.push(normal.x, normal.y, normal.z);
  }
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, VERTEX_SIZE));
  return prepare(geometry);
}
