import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

import type { Vec3 } from "@/lib/geometry";

const COMPONENTS = 3;
const TRIANGLE_VERTICES = 3;
const UV_COMPONENTS = 2;

type Point = readonly [Vec3, Vec3, Vec3];

const u = new Vector3();
const v = new Vector3();
const normal = new Vector3();
const toReference = new Vector3();

/** Does the triangle's normal point away from the `reference` point (rather than towards it)? */
function facesAway(triangle: Point, reference: Vec3): boolean {
  const [a, b, c] = triangle;
  u.set(b.x - a.x, b.y - a.y, b.z - a.z);
  v.set(c.x - a.x, c.y - a.y, c.z - a.z);
  normal.crossVectors(u, v);
  toReference.set(
    (a.x + b.x + c.x) / TRIANGLE_VERTICES - reference.x,
    (a.y + b.y + c.y) / TRIANGLE_VERTICES - reference.y,
    (a.z + b.z + c.z) / TRIANGLE_VERTICES - reference.z,
  );
  return normal.dot(toReference) >= 0;
}

/**
 * Triangles from explicit points, each wound to face away from (`away`) or towards (`towards`) a
 * reference point, so the caller does not have to think about winding order. Flat normals; uv zero.
 */
export function trianglesGeometry(
  triangles: readonly Point[],
  reference: Vec3,
  side: "away" | "towards" = "away",
): BufferGeometry {
  const positions: number[] = [];
  for (const triangle of triangles) {
    const [a, b, c] = triangle;
    const outward = facesAway(triangle, reference) === (side === "away");
    const ordered = outward ? [a, b, c] : [a, c, b];
    for (const p of ordered) positions.push(p.x, p.y, p.z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, COMPONENTS));
  geometry.setAttribute(
    "uv",
    new Float32BufferAttribute(
      new Float32Array((positions.length / COMPONENTS) * UV_COMPONENTS),
      UV_COMPONENTS,
    ),
  );
  geometry.computeVertexNormals();
  return geometry;
}

export interface SolidFace {
  /** The corners of a convex polygon, in order (either winding). */
  points: readonly Vec3[];
  /** Texture axes of this face (unit vectors). */
  uAxis: Vec3;
  vAxis: Vec3;
}

/**
 * A closed convex solid from polygon faces (hip roofs). Every face is fan-triangulated, wound
 * outwards and given its own planar UV (u along `uAxis`, v along `vAxis`, divided by the tile size).
 */
export function convexSolid(
  faces: readonly SolidFace[],
  tileSizeM: number,
  aspect = 1,
): BufferGeometry {
  const all = faces.flatMap((face) => face.points);
  const centre = {
    x: all.reduce((sum, p) => sum + p.x, 0) / all.length,
    y: all.reduce((sum, p) => sum + p.y, 0) / all.length,
    z: all.reduce((sum, p) => sum + p.z, 0) / all.length,
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  for (const face of faces) {
    const [first, ...rest] = face.points;
    if (!first) continue;
    for (let i = 0; i + 1 < rest.length; i += 1) {
      const second = rest[i];
      const third = rest[i + 1];
      if (!second || !third) continue;
      const triangle: Point = [first, second, third];
      const ordered = facesAway(triangle, centre) ? triangle : ([first, third, second] as const);
      for (const p of ordered) {
        positions.push(p.x, p.y, p.z);
        uvs.push(
          (p.x * face.uAxis.x + p.y * face.uAxis.y + p.z * face.uAxis.z) / tileSizeM,
          ((p.x * face.vAxis.x + p.y * face.vAxis.y + p.z * face.vAxis.z) * aspect) / tileSizeM,
        );
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, COMPONENTS));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, UV_COMPONENTS));
  geometry.computeVertexNormals();
  return geometry;
}
