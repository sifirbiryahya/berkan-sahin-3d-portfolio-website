import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";

import { NIGHT_POOL_NAMES, poolSpotsOf, type PoolDistrictId } from "@/config/nightPools";

import type { MaterialSet } from "@/three/materials/createMaterialSet";

const QUARTER_TURN = Math.PI / 2;
/** The unit pool: a flat square two metres across (uv 0..1), so an instance's scale is its radius. */
const UNIT_SIZE = 2;
/** Floats of a clip box: minX, minZ, maxX, maxZ. */
const CLIP_COMPONENTS = 4;
/** The pools lie flat: the instance matrix does not scale them in height. */
const FLAT = 1;

/**
 * One instanced mesh of all the night light pools of a district (stage 15F): a flat quad per
 * pool on the shared `nightPool` material, so it costs one draw call and none by day (the material
 * is hidden then). It casts and receives no shadow; the district's own visibility hides it with
 * the rest of the district. Returns null when the district has no pool to draw.
 */
export function createLightPools(
  district: PoolDistrictId,
  mats: MaterialSet,
  foliageScale = 1,
): InstancedMesh | null {
  const spots = poolSpotsOf(district, foliageScale);
  if (spots.length === 0) return null;
  const plane = new PlaneGeometry(UNIT_SIZE, UNIT_SIZE);
  plane.rotateX(-QUARTER_TURN);
  const geometry = plane;
  const clips = new Float32Array(spots.length * CLIP_COMPONENTS);
  const mesh = new InstancedMesh(geometry, mats.nightPool, spots.length);
  mesh.name = NIGHT_POOL_NAMES[district];
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const place = new Vector3();
  const size = new Vector3();
  const strength = new Color();
  spots.forEach((spot, index) => {
    place.set(spot.x, spot.y, spot.z);
    size.set(spot.radiusX, FLAT, spot.radiusZ);
    mesh.setMatrixAt(index, matrix.compose(place, turn, size));
    // The pool's strength rides in the red channel of its instance colour.
    mesh.setColorAt(index, strength.setRGB(spot.strength, 0, 0));
    clips.set(
      [spot.clip.minX, spot.clip.minZ, spot.clip.maxX, spot.clip.maxZ],
      index * CLIP_COMPONENTS,
    );
  });
  geometry.setAttribute("aClip", new InstancedBufferAttribute(clips, CLIP_COMPONENTS));
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
