import { Group, type Matrix4 } from "three";

import { HOUSE_VARIANTS } from "@/config/builders";
import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  FENCE,
  FENCE_RUNS,
  TREE,
  TREES,
  type PropSpot,
} from "@/config/props";
import { BOATS, CASTLE, LIGHTHOUSE, PIER } from "@/config/scenery";
import { FOUNTAIN, SEA_LEVEL, WORLD_HOUSE_LIST } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { instanceMatrix, instantiate } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";

import { createCastleIsland } from "./createCastleIsland";
import { createFence } from "./createFence";
import { createFountain } from "./createFountain";
import { createGround } from "./createGround";
import { createHouse } from "./createHouse";
import { createLantern } from "./createLantern";
import { createLighthouse } from "./createLighthouse";
import { createMountains } from "./createMountains";
import { createPier } from "./createPier";
import { createPlanter } from "./createPlanter";
import { createSailboat } from "./createSailboat";
import { createTree } from "./createTree";

/** Seeds of the prototypes (any fixed numbers: they only make the shapes reproducible). */
const SEEDS = { roundTree: 1, cypress: 2, planter: 3 } as const;

function spotMatrices(spots: readonly PropSpot[]): Matrix4[] {
  return spots.map((spot) =>
    instanceMatrix({ x: spot.x, y: 0, z: spot.z }, spot.yawDeg, spot.scale),
  );
}

/** One matrix per fence segment: the run's direction is local +x turned by its yaw. */
function fenceMatrices(): Matrix4[] {
  return FENCE_RUNS.flatMap((run) => {
    const yaw = degToRad(run.yawDeg);
    return Array.from({ length: run.segments }, (_, i) =>
      instanceMatrix(
        {
          x: run.x + Math.cos(yaw) * i * FENCE.segmentLength,
          y: 0,
          z: run.z - Math.sin(yaw) * i * FENCE.segmentLength,
        },
        run.yawDeg,
      ),
    );
  });
}

/**
 * The whole town square as one group: ground, the four houses (placed from `WORLD_HOUSES`), the
 * fountain, instanced props (trees, planters, lanterns, fence segments), the pier, lighthouse,
 * sailboats, the castle island and the mountains. Pure: it only needs the shared materials.
 */
export function buildWorld(mats: MaterialSet): Group {
  const world = new Group();
  world.name = "world";
  world.add(createGround(mats));

  for (const house of WORLD_HOUSE_LIST) {
    const group = createHouse(
      { id: house.id, footprint: house.footprint, ...HOUSE_VARIANTS[house.id] },
      mats,
    );
    group.position.set(house.position.x, house.position.y, house.position.z);
    group.rotation.y = degToRad(house.yawDeg);
    world.add(group);
  }

  const fountain = createFountain(mats);
  fountain.position.set(FOUNTAIN.position.x, FOUNTAIN.position.y, FOUNTAIN.position.z);
  world.add(fountain);

  world.add(
    instantiate(
      createTree({ kind: "round", seed: SEEDS.roundTree }, mats),
      spotMatrices(TREES.round),
      {
        name: "trees:round",
        tints: { foliage: TREE.tints },
      },
    ),
    instantiate(
      createTree({ kind: "cypress", seed: SEEDS.cypress }, mats),
      spotMatrices(TREES.cypress),
      {
        name: "trees:cypress",
        tints: { foliage: TREE.tints },
      },
    ),
    instantiate(createPlanter(SEEDS.planter, mats), spotMatrices(ALL_PLANTERS), {
      name: "planters",
    }),
    instantiate(createLantern(mats), spotMatrices(ALL_LANTERNS), { name: "lanterns" }),
    instantiate(createFence({ segments: 1 }, mats), fenceMatrices(), { name: "fences" }),
  );

  const pier = createPier(mats);
  pier.position.set(PIER.startX, 0, PIER.z);
  world.add(pier);

  const lighthouse = createLighthouse(mats);
  lighthouse.position.set(LIGHTHOUSE.position.x, 0, LIGHTHOUSE.position.z);
  world.add(lighthouse);

  BOATS.forEach((spot, index) => {
    const boat = createSailboat(mats);
    boat.name = `sailboat:${index}`;
    boat.position.set(spot.x, SEA_LEVEL, spot.z);
    boat.rotation.y = degToRad(spot.yawDeg);
    boat.scale.setScalar(spot.scale);
    world.add(boat);
  });

  const castle = createCastleIsland(mats);
  castle.position.set(CASTLE.position.x, 0, CASTLE.position.z);
  world.add(castle);

  world.add(createMountains(mats));
  return world;
}
