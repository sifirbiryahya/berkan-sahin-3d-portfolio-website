import { InstancedMesh, Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { NIGHT_POOL_NAMES, poolSpotsOf, type PoolDistrictId } from "@/config/nightPools";

import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { countStats } from "../stats";
import { createLightPools } from "./lightPools";

const DISTRICT_IDS: readonly PoolDistrictId[] = ["pier", "lunapark", "gym", "park", "garden"];
const LOW_TIER_SCALE = 0.5;
/** Components of an instance's clip box. */
const CLIP_COMPONENTS = 4;
/** Where the scale of x and z sit in a matrix's elements. */
const SCALE_X_AT = 0;
const SCALE_Z_AT = 10;
const mats = createFlatMaterialSet();

describe("createLightPools", () => {
  it.each(DISTRICT_IDS)("makes one instanced mesh for the %s, one instance per pool", (id) => {
    const mesh = createLightPools(id, mats);
    const spots = poolSpotsOf(id);
    expect(mesh).toBeInstanceOf(InstancedMesh);
    expect(mesh?.name).toBe(NIGHT_POOL_NAMES[id]);
    expect(mesh?.count).toBe(spots.length);
    // One mesh, one material: exactly one draw call (and none by day: the material is hidden).
    expect(mesh && countStats(mesh)).toMatchObject({ meshes: 1, materials: 1 });
    expect(mesh?.material).toBe(mats.nightPool);
    expect(mesh?.castShadow).toBe(false);
    expect(mesh?.receiveShadow).toBe(false);
  });

  it.each(DISTRICT_IDS)("puts each pool of the %s where its config spot is", (id) => {
    const mesh = createLightPools(id, mats);
    const spots = poolSpotsOf(id);
    const matrix = new Matrix4();
    const place = new Vector3();
    spots.forEach((spot, index) => {
      mesh?.getMatrixAt(index, matrix);
      place.setFromMatrixPosition(matrix);
      // The matrix holds 32-bit floats.
      expect(place.x).toBeCloseTo(spot.x);
      expect(place.y).toBeCloseTo(spot.y);
      expect(place.z).toBeCloseTo(spot.z);
      // The radius is the scale of the two-metre unit quad.
      expect(matrix.elements[SCALE_X_AT]).toBeCloseTo(spot.radiusX);
      expect(matrix.elements[SCALE_Z_AT]).toBeCloseTo(spot.radiusZ);
    });
  });

  it.each(DISTRICT_IDS)("gives every pool of the %s a clip box and a strength", (id) => {
    const mesh = createLightPools(id, mats);
    const spots = poolSpotsOf(id);
    const clips = mesh?.geometry.getAttribute("aClip");
    expect(clips?.count).toBe(spots.length);
    expect(clips?.itemSize).toBe(CLIP_COMPONENTS);
    spots.forEach((spot, index) => {
      // The clip box rides in 32-bit floats.
      expect(clips?.getX(index)).toBeCloseTo(spot.clip.minX, 4);
      expect(clips?.getZ(index)).toBeCloseTo(spot.clip.maxX, 4);
      expect(mesh?.instanceColor?.getX(index)).toBeCloseTo(spot.strength);
    });
  });

  it("draws fewer pools on the low tier for the pier, the fun fair and the park", () => {
    for (const id of ["pier", "lunapark", "park"] as const) {
      const full = createLightPools(id, mats, 1);
      const low = createLightPools(id, mats, LOW_TIER_SCALE);
      expect(low?.count ?? 0).toBeLessThan(full?.count ?? 0);
    }
  });
});
