import { Group, type Object3D } from "three";

import { OPEN_DISTRICTS, type District, type DistrictId } from "@/config/districts";
import { DISTRICT_BUILD_WEIGHTS } from "@/config/scene";

import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { BuildStage } from "@/three/world/stagedBuild";

import { DISTRICTS_GROUP_NAME, districtGroupName } from "./contract";
import type { DistrictBuildOptions, DistrictContent } from "./districtContent";
import { createDistrictShell } from "./districts/createDistrictShell";
import { createGardenBuild } from "./garden/createGarden";
import { createGymBuild } from "./gym/createGym";
import { createLunaparkBuild } from "./lunapark/createLunapark";
import { createParkBuild } from "./park/createPark";
import { createPierBuild } from "./pier/createPierBuild";

type DistrictContentBuilder = (mats: MaterialSet, options: DistrictBuildOptions) => DistrictContent;

/**
 * What each district holds besides its shell: the garden (12B), the park (12C), the gym (12D), the pier (12E) and the fun fair (12F),
 * each built in steps. Each later sub-stage adds its district here.
 */
const DISTRICT_CONTENT: Partial<Record<DistrictId, DistrictContentBuilder>> = {
  park: (mats, options) => createParkBuild(mats, options.foliageScale, options.models),
  garden: (mats, options) => createGardenBuild(mats, options.foliageScale, options.models),
  gym: (mats, options) => createGymBuild(mats, options.foliageScale, options.models),
  pier: (mats, options) => createPierBuild(mats, options.foliageScale, options.models),
  lunapark: (mats, options) => createLunaparkBuild(mats, options.foliageScale, options.models),
};

/** An empty group for the districts, ready for the build stages. */
export function createDistrictsGroup(): Group {
  const group = new Group();
  group.name = DISTRICTS_GROUP_NAME;
  return group;
}

/**
 * The build of the open districts (docs/adr/0019), run after the square is on the screen: per
 * district one stage for its shell (a new group, `district:<id>`, added to the target), one per
 * step of what it holds and a last one that makes its meshes. `onDistrict` is called once a
 * district is complete, so the scene can find its moving parts and redraw the shadow. Pure: it only
 * needs the shared materials.
 */
export function districtBuildStages(
  mats: MaterialSet,
  onDistrict: (district: District, group: Group, content: Object3D | null) => void = () =>
    undefined,
  districts: readonly District[] = OPEN_DISTRICTS,
  options: DistrictBuildOptions = { foliageScale: 1 },
): BuildStage<Group>[] {
  return districts.flatMap((district): BuildStage<Group>[] => {
    const group = new Group();
    group.name = districtGroupName(district.id);
    const content = DISTRICT_CONTENT[district.id]?.(mats, options);
    return [
      {
        name: `district:${district.id}:shell`,
        weight: DISTRICT_BUILD_WEIGHTS.shell,
        run: (target) => {
          group.add(createDistrictShell(district, mats));
          target.add(group);
        },
      },
      ...(content?.steps ?? []).map((step, index): BuildStage<Group> => ({
        name: `district:${district.id}:step:${index}`,
        weight: DISTRICT_BUILD_WEIGHTS.step,
        run: step,
      })),
      {
        name: `district:${district.id}:content`,
        weight: DISTRICT_BUILD_WEIGHTS.content,
        run: () => {
          const built = content?.finish() ?? null;
          if (built) group.add(built);
          onDistrict(district, group, built);
        },
      },
    ];
  });
}

/** Every open district in one group, built synchronously (tests, budgets). */
export function buildDistricts(
  mats: MaterialSet,
  options: DistrictBuildOptions = { foliageScale: 1 },
): Group {
  const group = createDistrictsGroup();
  for (const stage of districtBuildStages(mats, undefined, undefined, options)) stage.run(group);
  return group;
}
