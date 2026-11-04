import { Vector3, type BufferGeometry } from "three";

import type { Vec3 } from "@/lib/geometry";

const TRIANGLE_VERTICES = 3;

function assertFlat(geometry: BufferGeometry): void {
  if (geometry.index) throw new Error("UV projection needs a non-indexed geometry (call prepare)");
}

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const edge1 = new Vector3();
const edge2 = new Vector3();

/**
 * Box projection baked into the UV coordinates: every triangle is projected along the axis its
 * face looks along most, with UV = position / tile size (so the texture scale is the same on every
 * surface and the material can keep `repeat = 1`). `aspect` is picture width over height; the
 * v coordinate runs `aspect` times faster so a 2:1 picture is not stretched.
 */
export function applyWorldUV(
  geometry: BufferGeometry,
  tileSizeM: number,
  aspect = 1,
): BufferGeometry {
  assertFlat(geometry);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const uScale = 1 / tileSizeM;
  const vScale = aspect / tileSizeM;

  for (let i = 0; i + TRIANGLE_VERTICES <= position.count; i += TRIANGLE_VERTICES) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    edge1.subVectors(b, a);
    edge2.subVectors(c, a);
    edge1.cross(edge2);
    const nx = Math.abs(edge1.x);
    const ny = Math.abs(edge1.y);
    const nz = Math.abs(edge1.z);

    for (let k = 0; k < TRIANGLE_VERTICES; k += 1) {
      const p = k === 0 ? a : k === 1 ? b : c;
      if (ny >= nx && ny >= nz) {
        uv.setXY(i + k, p.x * uScale, p.z * vScale);
      } else if (nx >= nz) {
        uv.setXY(i + k, p.z * uScale, p.y * vScale);
      } else {
        uv.setXY(i + k, p.x * uScale, p.y * vScale);
      }
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

/**
 * Planar projection along explicit axes: u runs along `uAxis` (a roof's eave), v along `vAxis` (down
 * the slope). Both axes are unit vectors in the geometry's own frame.
 */
export function applyPlanarUV(
  geometry: BufferGeometry,
  tileSizeM: number,
  uAxis: Vec3,
  vAxis: Vec3,
  aspect = 1,
): BufferGeometry {
  assertFlat(geometry);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const uScale = 1 / tileSizeM;
  const vScale = aspect / tileSizeM;
  for (let i = 0; i < position.count; i += 1) {
    a.fromBufferAttribute(position, i);
    uv.setXY(
      i,
      (a.x * uAxis.x + a.y * uAxis.y + a.z * uAxis.z) * uScale,
      (a.x * vAxis.x + a.y * vAxis.y + a.z * vAxis.z) * vScale,
    );
  }
  uv.needsUpdate = true;
  return geometry;
}
