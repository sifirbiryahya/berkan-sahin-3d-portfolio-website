import type { BufferGeometry } from "three";

import type { Vec3 } from "@/lib/geometry";

import { paint } from "@/three/geometry/attributes";
import { boxGeometry, place, type BoxFace } from "@/three/geometry/shapes";
import { applyWorldUV } from "@/three/geometry/uv";
import { surfaceUV, type SurfaceName } from "@/three/materials/surfaces";

/**
 * Finish a part: bake the texture scale of `surface` into its UV (box projection; `null` = no
 * texture, uv stay zero) and give it a vertex colour. The part must already be `prepare`d.
 */
export function styled(
  geometry: BufferGeometry,
  surface: SurfaceName | null,
  color: string,
): BufferGeometry {
  if (surface) {
    const { tileSizeM, aspect } = surfaceUV(surface);
    applyWorldUV(geometry, tileSizeM, aspect);
  }
  return paint(geometry, color);
}

export interface BlockSpec {
  size: Vec3;
  /** Centre of the block. */
  at: Vec3;
  surface: SurfaceName | null;
  color: string;
  /** Rotation about z in radians (diagonal braces, roof slabs). */
  rotationZ?: number;
  omit?: readonly BoxFace[];
}

/** A coloured, textured, placed box: the building block of most builders. */
export function block(spec: BlockSpec): BufferGeometry {
  const geometry = boxGeometry(spec.size, spec.omit ?? []);
  if (spec.rotationZ) place(geometry, { rotation: { x: 0, y: 0, z: spec.rotationZ } });
  place(geometry, { position: spec.at });
  return styled(geometry, spec.surface, spec.color);
}
