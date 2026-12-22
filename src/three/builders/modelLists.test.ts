import type { Object3D } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICT_MODEL_IDS, WORLD_MODEL_IDS } from "@/config/models";
import { QUALITY, QUALITY_TIERS } from "@/config/quality";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { buildDistricts } from "./buildDistricts";
import { buildWorld } from "./buildWorld";
import { createBoat } from "./createBoat";
import { countStats } from "./stats";
import { meshesOf, positionHash } from "./testing";

/**
 * The square and the districts load their own model lists (stage 17A). A model missing from a list
 * would be drawn procedurally without a word, so each build is compared with the same build made
 * with both lists together.
 */

const mats = createFlatMaterialSet();
const BOTH = [...new Set([...WORLD_MODEL_IDS, ...DISTRICT_MODEL_IDS])];

function fingerprint(root: Object3D) {
  return {
    meshes: meshesOf(root).length,
    triangles: countStats(root).triangles,
    positions: positionHash(root),
  };
}

describe.each(QUALITY_TIERS)("the model lists on the %s tier", (tier) => {
  const { foliageScale } = QUALITY[tier];

  it("give the square and the boat everything they draw", async () => {
    const own = await loadModelSetFromDisk(WORLD_MODEL_IDS, tier);
    const all = await loadModelSetFromDisk(BOTH, tier);
    expect(fingerprint(buildWorld(mats, { foliageScale, models: own }))).toEqual(
      fingerprint(buildWorld(mats, { foliageScale, models: all })),
    );
    expect(fingerprint(createBoat(mats, own))).toEqual(fingerprint(createBoat(mats, all)));
  });

  it("give the districts everything they draw", async () => {
    const own = await loadModelSetFromDisk(DISTRICT_MODEL_IDS, tier);
    const all = await loadModelSetFromDisk(BOTH, tier);
    expect(fingerprint(buildDistricts(mats, { foliageScale, models: own }))).toEqual(
      fingerprint(buildDistricts(mats, { foliageScale, models: all })),
    );
  });
});
