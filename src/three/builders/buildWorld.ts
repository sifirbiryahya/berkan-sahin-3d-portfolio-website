import { Group, type Matrix4, type Object3D } from "three";

import { HOUSE_VARIANTS } from "@/config/builders";
import { FOREST, GROUND_COVER } from "@/config/flora";
import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  BENCHES,
  BUSH,
  BUSHES,
  FENCE,
  FENCE_RUNS,
  FLOWER_BEDS,
  FLOWER_BUSHES,
  MARKET_STALLS,
  PLANTER,
  ROSE_BUSHES,
  TREE,
  TREES,
  WELLS,
  type PropSpot,
} from "@/config/props";
import { RIM_ROSES } from "@/config/garden";
import { BUILD_STAGE_WEIGHTS } from "@/config/scene";
import { treehousePosition, treehouseYawDeg } from "@/config/treehouse";
import { BOATS, CASTLE, LIGHTHOUSE, MOUNTAINS, PIER } from "@/config/scenery";
import { FOUNTAIN, SEA_LEVEL, WORLD_HOUSE_LIST } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { instanceMatrix, instantiate } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { emptyModelSet, type ModelSet } from "@/three/models/modelSet";
import type { BuildStage } from "@/three/world/stagedBuild";

import { beachGeometry } from "./createBeach";
import { createBush } from "./createBush";
import { createRoseBush } from "./flowers/createRoseBush";
import {
  FAR_FLOWERS_FLAG,
  SQUARE_DETAIL_FLAG,
  SQUARE_FAR_FLAG,
  WILDFLOWERS_NAME,
  houseGroupName,
} from "./contract";
import { createCastleIsland } from "./createCastleIsland";
import { createClutter } from "./createClutter";
import { createFarHouses } from "./createFarHouses";
import { createFence } from "./createFence";
import { createFountain } from "./createFountain";
import {
  assembleGround,
  landRingGeometry,
  pavingTextureTint,
  plazaDiscGeometry,
  plazaInlay,
} from "./createGround";
import { createTuft, createWildflower } from "./createGroundCover";
import { startHouse } from "./createHouse";
import { createLantern } from "./createLantern";
import { createMarketStalls } from "./createMarketStalls";
import { createLighthouse } from "./createLighthouse";
import { assembleMountains, mountainLayerGeometry } from "./createMountains";
import { pathGeometries } from "./createPaths";
import { createPier } from "./createPier";
import { createPlanter } from "./createPlanter";
import { createTreehouse } from "./treehouse/createTreehouse";
import { createSailboat } from "./createSailboat";
import { createFarTree, createTree, type TreeDetail } from "./createTree";
import {
  flowerPlantings,
  forestPlantings,
  takeScaled,
  tuftPlantings,
  type Planting,
} from "./scatter";
import { farLandGeometry } from "./terrain";
import type { GroundParts } from "./createGround";

/** Seeds of the prototypes (any fixed numbers: they only make the shapes reproducible). */
const SEEDS = {
  roundTree: 1,
  cypress: 2,
  pine: 4,
  planter: 3,
  bush: 5,
  flowerBush: 6,
  farRound: 7,
  farPine: 8,
} as const;

export interface WorldBuildOptions {
  /** Share of the optional vegetation (forests, tufts, flowers) to build: `QUALITY[tier].foliageScale`. */
  foliageScale?: number;
  /**
   * The baked models (docs/adr/0021). A model that is missing is drawn procedurally; without a set
   * every object is (the stage tests that do not need the files).
   */
  models?: ModelSet;
}

/**
 * Flag a prop group of the square so it is hidden when the camera is far from the square
 * (`SQUARE_DETAIL_FLAG`). It must be added directly to the world.
 */
function flagSquareDetail<T extends Object3D>(group: T): T {
  group.userData[SQUARE_DETAIL_FLAG] = true;
  return group;
}

/**
 * Flag a large prop of the square so it is hidden from the far districts, further out than the
 * small props (`SQUARE_FAR_FLAG`). It must be added directly to the world.
 */
function flagSquareFar<T extends Object3D>(group: T): T {
  group.userData[SQUARE_FAR_FLAG] = true;
  return group;
}

function spotMatrices(spots: readonly PropSpot[]): Matrix4[] {
  return spots.map((spot) =>
    instanceMatrix({ x: spot.x, y: 0, z: spot.z }, spot.yawDeg, spot.scale),
  );
}

function plantingMatrices(plantings: readonly Planting[]): Matrix4[] {
  return plantings.map((item) => instanceMatrix(item, item.yawDeg, item.scale));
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
 * The build of the town square as a list of stages that fill one group: the ground (disc, lawn,
 * far hills), each house (in a few steps, placed from `WORLD_HOUSES`), the fountain, the instanced
 * trees, bushes and props, the merged clutter, the ground cover and the far forests, the pier,
 * lighthouse, sailboats, castle island and mountains (one stage per layer). Nothing is built until
 * a stage runs, so a scheduler can spread the work over many short tasks (`runStagedBuild`): a
 * stage should stay around 25 ms or less. Pure: it only needs the shared materials. The districts
 * (with the playground corner and the rose garden) are built later, after the square is shown
 * (`buildDistricts.ts`, docs/adr/0019).
 */
export function worldBuildStages(
  mats: MaterialSet,
  options: WorldBuildOptions = {},
): BuildStage<Group>[] {
  const weights = BUILD_STAGE_WEIGHTS;
  const foliageScale = options.foliageScale ?? 1;
  const models = options.models ?? emptyModelSet();
  // The low tier (a share of the vegetation) gets the coarser trees too (docs/adr/0017).
  const light = foliageScale < 1;
  const treeDetail: TreeDetail = light ? "light" : "full";
  const stages: BuildStage<Group>[] = [];
  const add = (name: string, weight: number, run: (world: Group) => void) => {
    stages.push({ name, weight, run });
  };

  // The ground, in pieces that are merged at the end.
  const ground: Partial<GroundParts> = {};
  add("ground:disc", weights.groundDisc, () => {
    ground.disc = plazaDiscGeometry();
  });
  add("ground:land", weights.groundLand, () => {
    ground.land = landRingGeometry(pavingTextureTint(mats));
    ground.inlay = plazaInlay();
    ground.paths = pathGeometries();
  });
  add("ground:far", weights.groundFar, () => {
    ground.far = farLandGeometry();
    ground.beach = beachGeometry();
  });
  add("ground", weights.groundAssemble, (world) => {
    const { disc, inlay, land, far, paths, beach } = ground;
    if (!disc || !inlay || !land || !far || !paths || !beach) {
      throw new Error("The ground pieces are built before the ground");
    }
    world.add(assembleGround({ disc, inlay, land, far, paths, beach }, mats));
  });

  for (const house of WORLD_HOUSE_LIST) {
    const build = startHouse(
      { id: house.id, footprint: house.footprint, ...HOUSE_VARIANTS[house.id] },
      mats,
    );
    // The house is only created when its stage list is built: cheap (no geometry until a step runs).
    build.steps.forEach((step, index) => {
      add(`house:${house.id}:${index}`, weights.houseStep, () => step());
    });
    add(`house:${house.id}`, weights.houseStep, (world) => {
      const group = build.result();
      place(world, group, house.position.x, house.position.y, house.position.z, house.yawDeg);
    });
  }

  // Phones draw the houses as one from far off (stage 19A): merged once they all stand.
  if (light) {
    add("houses:far", weights.houseStep, (world) => {
      const houses = WORLD_HOUSE_LIST.map((house) => {
        const group = world.getObjectByName(houseGroupName(house.id));
        if (!(group instanceof Group)) throw new Error(`House "${house.id}" is not built`);
        return group;
      });
      world.add(createFarHouses(houses, mats));
    });
  }

  add("fountain", weights.fountain, (world) => {
    const { x, y, z } = FOUNTAIN.position;
    place(world, flagSquareFar(createFountain(mats, models)), x, y, z);
  });

  add("trees", weights.trees, (world) => {
    world.add(
      instantiate(
        createTree({ kind: "round", seed: SEEDS.roundTree, detail: treeDetail }, mats, models),
        spotMatrices(TREES.round),
        { name: "trees:round", tints: { foliage: TREE.tints } },
      ),
      instantiate(
        createTree({ kind: "cypress", seed: SEEDS.cypress, detail: treeDetail }, mats, models),
        spotMatrices(TREES.cypress),
        { name: "trees:cypress", tints: { foliage: TREE.tints } },
      ),
      instantiate(
        createTree({ kind: "pine", seed: SEEDS.pine, detail: treeDetail }, mats, models),
        spotMatrices(TREES.pine),
        {
          name: "trees:pine",
          tints: { foliage: TREE.tints },
        },
      ),
    );
  });

  add("bushes", weights.bushes, (world) => {
    world.add(
      flagSquareFar(
        instantiate(createBush(SEEDS.bush, false, mats, models), spotMatrices(BUSHES), {
          name: "bushes",
          tints: { foliage: BUSH.tints },
        }),
      ),
      flagSquareDetail(
        instantiate(
          createBush(SEEDS.flowerBush, true, mats, models, light),
          spotMatrices(FLOWER_BUSHES),
          {
            name: "flower-bushes",
            tints: { foliage: BUSH.tints, blossoms: BUSH.flowerTints },
          },
        ),
      ),
      // The rim's rose bushes: real rose bushes, a colour each.
      flagSquareFar(
        instantiate(createRoseBush(mats), spotMatrices(ROSE_BUSHES), {
          name: "rose-bushes",
          tints: { blossoms: RIM_ROSES.tints },
        }),
      ),
    );
  });

  add("props", weights.props, (world) => {
    world.add(
      flagSquareDetail(
        instantiate(
          createPlanter(SEEDS.planter, mats, "square", light),
          spotMatrices(ALL_PLANTERS),
          {
            name: "planters",
            tints: { blossoms: PLANTER.tints },
          },
        ),
      ),
      flagSquareDetail(
        instantiate(createLantern(mats, models), spotMatrices(ALL_LANTERNS), { name: "lanterns" }),
      ),
      flagSquareFar(
        instantiate(createFence({ segments: 1 }, mats, models), fenceMatrices(), {
          name: "fences",
        }),
      ),
    );
  });

  add("market", weights.clutter, (world) => {
    world.add(flagSquareFar(createMarketStalls(MARKET_STALLS, mats, models)));
  });

  add("clutter", weights.clutter, (world) => {
    world.add(
      flagSquareDetail(
        createClutter({ benches: BENCHES, wells: WELLS, beds: FLOWER_BEDS }, mats, models),
      ),
    );
  });

  add("treehouse", weights.treehouse, (world) => {
    const { x, z } = treehousePosition();
    place(world, flagSquareFar(createTreehouse(mats)), x, 0, z, treehouseYawDeg());
  });

  add("pier", weights.pier, (world) => place(world, createPier(mats), PIER.startX, 0, PIER.z));
  add("lighthouse", weights.lighthouse, (world) =>
    place(world, createLighthouse(mats), LIGHTHOUSE.position.x, 0, LIGHTHOUSE.position.z),
  );

  BOATS.forEach((spot, index) => {
    add(`boat:${index}`, weights.boat, (world) => {
      const boat = createSailboat(mats, spot.palette, models);
      boat.name = `sailboat:${index}`;
      boat.scale.setScalar(spot.scale);
      place(world, boat, spot.x, SEA_LEVEL, spot.z, spot.yawDeg);
    });
  });

  add("castle", weights.castle, (world) =>
    place(world, createCastleIsland(mats, models), CASTLE.position.x, 0, CASTLE.position.z),
  );

  // Optional vegetation: the share of it that the quality tier allows.
  add("ground-cover", weights.groundCover, (world) => {
    const { tufts, flowers } = GROUND_COVER;
    const wild = instantiate(
      createWildflower(mats),
      plantingMatrices(takeScaled(flowerPlantings(), foliageScale)),
      { name: WILDFLOWERS_NAME, tints: { heads: flowers.colors } },
    );
    wild.userData[FAR_FLOWERS_FLAG] = light;
    world.add(
      instantiate(createTuft(mats), plantingMatrices(takeScaled(tuftPlantings(), foliageScale)), {
        name: "tufts",
        tints: { tuft: tufts.tints },
      }),
      wild,
    );
  });

  add("forest", weights.forest, (world) => {
    const trees = takeScaled(forestPlantings(), foliageScale);
    const of = (kind: "pine" | "round") => trees.filter((tree) => tree.kind === kind);
    world.add(
      instantiate(
        createFarTree("round", SEEDS.farRound, mats, models),
        plantingMatrices(of("round")),
        {
          name: "forest:round",
          tints: { foliage: FOREST.tints },
        },
      ),
      instantiate(
        createFarTree("pine", SEEDS.farPine, mats, models),
        plantingMatrices(of("pine")),
        {
          name: "forest:pine",
          tints: { foliage: FOREST.tints },
        },
      ),
    );
  });

  // The mountains: one stage per layer, merged at the end into one mesh.
  const layers = new Map<number, ReturnType<typeof mountainLayerGeometry>>();
  MOUNTAINS.ridges.forEach((_, index) => {
    add(`mountains:${index}`, weights.mountainLayer, () => {
      layers.set(index, mountainLayerGeometry(index, foliageScale < 1 ? "low" : "full"));
    });
  });
  add("mountains", weights.mountainAssemble, (world) => {
    const ordered = MOUNTAINS.ridges.map((_, index) => {
      const layer = layers.get(index);
      if (!layer) throw new Error(`Mountain layer ${index} is built before the mountains`);
      return layer;
    });
    world.add(assembleMountains(ordered, mats));
  });
  return stages;
}

/** An empty world group, ready for the build stages. */
export function createWorldGroup(): Group {
  const world = new Group();
  world.name = "world";
  return world;
}

/** The whole town square as one group, built synchronously (all stages in a row). */
export function buildWorld(mats: MaterialSet, options: WorldBuildOptions = {}): Group {
  const world = createWorldGroup();
  for (const stage of worldBuildStages(mats, options)) stage.run(world);
  return world;
}
