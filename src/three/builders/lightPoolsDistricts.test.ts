import { InstancedMesh, Mesh, type Group } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICTS, type DistrictId } from "@/config/districts";
import { NIGHT_POOL_NAMES, type PoolDistrictId } from "@/config/nightPools";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { createGarden } from "./garden/createGarden";
import { createGym } from "./gym/createGym";
import { createLunapark } from "./lunapark/createLunapark";
import { createPark } from "./park/createPark";
import { createWalkablePier } from "./pier/createPierBuild";
import { countStats } from "./stats";

/** The shell (floor, gate posts and name board) is built apart: a floor and a timber mesh. */
const SHELL_CALLS = 2;
/** The most draw calls a district may have, shell included (docs/adr/0019). */
const DISTRICT_CALLS = 25;
const LOW_TIER_SCALE = 0.5;
const mats = createFlatMaterialSet();

const BUILDS: Record<PoolDistrictId, (scale: number) => Group> = {
  pier: (scale) => createWalkablePier(mats, scale),
  lunapark: (scale) => createLunapark(mats, scale),
  gym: (scale) => createGym(mats, scale),
  park: (scale) => createPark(mats, scale),
  garden: (scale) => createGarden(mats, scale),
};

function poolMeshes(group: Group, id: PoolDistrictId): Mesh[] {
  const found: Mesh[] = [];
  group.traverse((object) => {
    if (object instanceof Mesh && object.name === NIGHT_POOL_NAMES[id]) found.push(object);
  });
  return found;
}

describe.each(Object.keys(BUILDS) as PoolDistrictId[])("the %s's night pools", (id) => {
  const build = BUILDS[id];

  it("are one instanced mesh, and so one draw call at night", () => {
    for (const scale of [1, LOW_TIER_SCALE]) {
      const pools = poolMeshes(build(scale), id);
      expect(pools).toHaveLength(1);
      expect(pools[0]).toBeInstanceOf(InstancedMesh);
      expect(pools[0]?.material).toBe(mats.nightPool);
    }
  });

  it("add exactly one call to the district, which stays within its 25", () => {
    for (const scale of [1, LOW_TIER_SCALE]) {
      const group = build(scale);
      const all = countStats(group).meshes;
      const pools = poolMeshes(group, id).length;
      expect(pools).toBe(1);
      expect(all + SHELL_CALLS).toBeLessThanOrEqual(DISTRICT_CALLS);
      expect(all + SHELL_CALLS).toBeLessThanOrEqual(DISTRICTS[id as DistrictId].budget.drawCalls);
    }
  });

  it("are not drawn by day: the pool material is hidden until the night shows it", () => {
    expect(mats.nightPool.visible).toBe(false);
  });
});
