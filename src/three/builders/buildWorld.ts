import { Group, type Matrix4, type Object3D } from "three";

import { HOUSE_VARIANTS } from "@/config/builders";
import { BUILD_STAGE_WEIGHTS } from "@/config/scene";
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
import type { BuildStage } from "@/three/world/stagedBuild";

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

/** Adds `object` to the world after placing it. */
function place(world: Group, object: Object3D, x: number, y: number, z: number, yawDeg = 0): void {
  object.position.set(x, y, z);
  object.rotation.y = degToRad(yawDeg);
  world.add(object);
}

/**
 * The build of the town square as a list of stages that fill one group, in the order the old
 * single function used: the ground, each house (placed from `WORLD_HOUSES`), the fountain, the
 * instanced props (trees, planters, lanterns, fence segments), the pier, lighthouse, sailboats,
 * castle island and mountains. Nothing is built until a stage runs, so a scheduler can spread the
 * work over several tasks (`runStagedBuild`). Pure: it only needs the shared materials.
 */
export function worldBuildStages(mats: MaterialSet): BuildStage<Group>[] {
  const weights = BUILD_STAGE_WEIGHTS;
  const stages: BuildStage<Group>[] = [
    { name: "ground", weight: weights.ground, run: (world) => world.add(createGround(mats)) },
  ];

  for (const house of WORLD_HOUSE_LIST) {
    stages.push({
      name: `house:${house.id}`,
      weight: weights.house,
      run: (world) => {
        const group = createHouse(
          { id: house.id, footprint: house.footprint, ...HOUSE_VARIANTS[house.id] },
          mats,
        );
        place(world, group, house.position.x, house.position.y, house.position.z, house.yawDeg);
      },
    });
  }

  stages.push(
    {
      name: "fountain",
      weight: weights.fountain,
      run: (world) => {
        const { x, y, z } = FOUNTAIN.position;
        place(world, createFountain(mats), x, y, z);
      },
    },
    {
      name: "trees",
      weight: weights.trees,
      run: (world) => {
        world.add(
          instantiate(
            createTree({ kind: "round", seed: SEEDS.roundTree }, mats),
            spotMatrices(TREES.round),
            { name: "trees:round", tints: { foliage: TREE.tints } },
          ),
          instantiate(
            createTree({ kind: "cypress", seed: SEEDS.cypress }, mats),
            spotMatrices(TREES.cypress),
            { name: "trees:cypress", tints: { foliage: TREE.tints } },
          ),
        );
      },
    },
    {
      name: "props",
      weight: weights.props,
      run: (world) => {
        world.add(
          instantiate(createPlanter(SEEDS.planter, mats), spotMatrices(ALL_PLANTERS), {
            name: "planters",
          }),
          instantiate(createLantern(mats), spotMatrices(ALL_LANTERNS), { name: "lanterns" }),
          instantiate(createFence({ segments: 1 }, mats), fenceMatrices(), { name: "fences" }),
        );
      },
    },
    {
      name: "pier",
      weight: weights.pier,
      run: (world) => place(world, createPier(mats), PIER.startX, 0, PIER.z),
    },
    {
      name: "lighthouse",
      weight: weights.lighthouse,
      run: (world) =>
        place(world, createLighthouse(mats), LIGHTHOUSE.position.x, 0, LIGHTHOUSE.position.z),
    },
    {
      name: "boats",
      weight: weights.boats,
      run: (world) => {
        BOATS.forEach((spot, index) => {
          const boat = createSailboat(mats);
          boat.name = `sailboat:${index}`;
          boat.scale.setScalar(spot.scale);
          place(world, boat, spot.x, SEA_LEVEL, spot.z, spot.yawDeg);
        });
      },
    },
    {
      name: "castle",
      weight: weights.castle,
      run: (world) =>
        place(world, createCastleIsland(mats), CASTLE.position.x, 0, CASTLE.position.z),
    },
    {
      name: "mountains",
      weight: weights.mountains,
      run: (world) => world.add(createMountains(mats)),
    },
  );
  return stages;
}

/** An empty world group, ready for the build stages. */
export function createWorldGroup(): Group {
  const world = new Group();
  world.name = "world";
  return world;
}

/** The whole town square as one group, built synchronously (all stages in a row). */
export function buildWorld(mats: MaterialSet): Group {
  const world = createWorldGroup();
  for (const stage of worldBuildStages(mats)) stage.run(world);
  return world;
}
