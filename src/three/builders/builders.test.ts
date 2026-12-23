import { Box3, Group, Mesh, Raycaster, Vector3, type Object3D } from "three";
import { describe, expect, it } from "vitest";

import { HOUSE, HOUSE_VARIANTS } from "@/config/builders";
import { BUDGET } from "@/config/budget";
import { BENCHES, FLOWER_BEDS, MARKET_STALLS, WELLS } from "@/config/props";
import { NIGHT_POOL_NAMES } from "@/config/nightPools";
import { BOATS, PIER } from "@/config/scenery";
import { DOOR_FRONT_DISTANCE, WORLD_HOUSE_LIST, type WorldHouse } from "@/config/world";
import { PART_ATTRIBUTES } from "@/three/geometry/attributes";
import { createFlatMaterialSet, type MaterialSet } from "@/three/materials/createMaterialSet";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { ANCHORS, HOUSE_ANCHORS, MESH_NAMES, houseGroupName } from "./contract";
import { createBush } from "./createBush";
import { createCastleIsland } from "./createCastleIsland";
import { createClutter } from "./createClutter";
import { createFence } from "./createFence";
import { createFountain } from "./createFountain";
import { createGround } from "./createGround";
import { createTuft, createWildflower } from "./createGroundCover";
import { createHouse, type HouseOptions } from "./createHouse";
import { createLantern } from "./createLantern";
import { createMarketStalls } from "./createMarketStalls";
import { createLighthouse } from "./createLighthouse";
import { createMountains } from "./createMountains";
import { createPier } from "./createPier";
import { createPlanter } from "./createPlanter";
import { createSailboat } from "./createSailboat";
import { createFarTree, createTree } from "./createTree";
import { createGarden } from "./garden/createGarden";
import { createPark } from "./park/createPark";
import { createTreehouse } from "./treehouse/createTreehouse";
import { countStats } from "./stats";
import { meshesOf, nonFiniteCount, positionHash } from "./testing";

const mats: MaterialSet = createFlatMaterialSet();

/**
 * The meshes the part contract (position, normal, uv, colour; counter-clockwise triangles) holds
 * for: the night light pools are not parts, they are instanced quads on their own shader (their
 * own tests are in `parts/lightPools.test.ts`).
 */
function contractMeshes(root: Object3D): Mesh[] {
  const pools: readonly string[] = Object.values(NIGHT_POOL_NAMES);
  return meshesOf(root).filter((mesh) => !pools.includes(mesh.name));
}
// The real baked models (public/models), as the browser loads them (docs/adr/0021).
const models = await loadModelSetFromDisk();
const RAY_HEIGHT = 50;
/** A point on the water, past the quay (east of the pier start). */
const PIER_REACH = 12;

function houseOptions(house: WorldHouse): HouseOptions {
  return { id: house.id, footprint: house.footprint, ...HOUSE_VARIANTS[house.id] };
}

function buildHouse(house: WorldHouse): Group {
  return createHouse(houseOptions(house), mats);
}

/** Every builder of the square, with the baked models. The procedural fallbacks are in FALLBACKS. */
const BUILDERS: Record<string, () => Group> = {
  "house:cv": () => buildHouse(WORLD_HOUSE_LIST.find((h) => h.id === "cv") as WorldHouse),
  "house:about": () => buildHouse(WORLD_HOUSE_LIST.find((h) => h.id === "about") as WorldHouse),
  "house:posts": () => buildHouse(WORLD_HOUSE_LIST.find((h) => h.id === "posts") as WorldHouse),
  "house:contact": () => buildHouse(WORLD_HOUSE_LIST.find((h) => h.id === "contact") as WorldHouse),
  fountain: () => createFountain(mats, models),
  "tree:round": () => createTree({ kind: "round", seed: 1 }, mats, models),
  "tree:cypress": () => createTree({ kind: "cypress", seed: 1 }, mats, models),
  "tree:pine": () => createTree({ kind: "pine", seed: 1 }, mats, models),
  "far-tree:round": () => createFarTree("round", 1, mats, models),
  "far-tree:pine": () => createFarTree("pine", 1, mats, models),
  bush: () => createBush(1, false, mats, models),
  "flower-bush": () => createBush(1, true, mats, models),
  tuft: () => createTuft(mats),
  wildflower: () => createWildflower(mats),
  clutter: () =>
    createClutter(
      {
        // The square's benches, well and beds plus one of each room prop.
        benches: BENCHES,
        wells: WELLS,
        beds: FLOWER_BEDS,
        barrels: [ROOM_PROP_SPOT],
        crates: [ROOM_PROP_SPOT],
        stacks: [ROOM_PROP_SPOT],
        sacks: [ROOM_PROP_SPOT],
      },
      mats,
      models,
    ),
  "market-stalls": () => createMarketStalls(MARKET_STALLS, mats, models),
  fence: () => createFence({ segments: 3 }, mats, models),
  planter: () => createPlanter(1, mats),
  "planter (low tier)": () => createPlanter(1, mats, "square", true),
  "flower-bush (low tier)": () => createBush(1, true, mats, models, true),
  lantern: () => createLantern(mats, models),
  pier: () => createPier(mats),
  sailboat: () => createSailboat(mats, 0, models),
  "sailboat:1": () => createSailboat(mats, 1, models),
  "sailboat:2": () => createSailboat(mats, BOATS[2]?.palette ?? 0, models),
  lighthouse: () => createLighthouse(mats),
  "castle-island": () => createCastleIsland(mats, models),
  mountains: () => createMountains(mats),
  ground: () => createGround(mats),
  park: () => createPark(mats),
  garden: () => createGarden(mats),
  treehouse: () => createTreehouse(mats),
};

/**
 * The builders that have a baked model draw a procedural object when the model is missing (a file
 * failed to load): those versions stay tested, under the caps they had before the models.
 */
const FALLBACKS: Record<string, () => Group> = {
  "fountain (procedural)": () => createFountain(mats),
  "tree:round (procedural)": () => createTree({ kind: "round", seed: 1 }, mats),
  "tree:cypress (procedural)": () => createTree({ kind: "cypress", seed: 1 }, mats),
  "tree:pine (procedural)": () => createTree({ kind: "pine", seed: 1 }, mats),
  "far-tree:round (procedural)": () => createFarTree("round", 1, mats),
  "far-tree:pine (procedural)": () => createFarTree("pine", 1, mats),
  "bush (procedural)": () => createBush(1, false, mats),
  "flower-bush (procedural)": () => createBush(1, true, mats),
  "fence (procedural)": () => createFence({ segments: 3 }, mats),
  "sailboat (procedural)": () => createSailboat(mats),
  "castle-island (procedural)": () => createCastleIsland(mats),
  "market-stalls (procedural)": () => createMarketStalls(MARKET_STALLS, mats),
  "lantern (procedural)": () => createLantern(mats),
  "clutter (procedural)": () =>
    createClutter({ benches: BENCHES, wells: WELLS, beds: FLOWER_BEDS }, mats),
};

/** Where the sample room props (barrel, crate, stack, sack) of the clutter check stand. */
const ROOM_PROP_SPOT = { x: 0, z: 0 } as const;

/**
 * Total triangle caps for the small builders (a regression alarm, not a design limit). The baked
 * models are far lighter than the procedural trees were (a tree is 100 to 200 triangles, docs/adr/0021);
 * the castle, the stalls with their goods and the ship are the heavier ones.
 */
const BUILDER_TRIANGLE_CAP: Record<string, number> = {
  fountain: 1600,
  "tree:round": 150,
  "tree:cypress": 100,
  "tree:pine": 250,
  "far-tree:round": 80,
  "far-tree:pine": 100,
  bush: 80,
  // The baked bush and the roses, built petal by petal (config/flowers.ts, docs/adr/0017).
  "flower-bush": 600,
  "flower-bush (low tier)": 420,
  tuft: 30,
  wildflower: 80,
  clutter: 5200,
  "market-stalls": 2500,
  fence: 300,
  planter: 1200,
  "planter (low tier)": 620,
  lantern: 200,
  pier: 500,
  sailboat: 450,
  "sailboat:1": 500,
  // The small ship is the heaviest of the three models.
  "sailboat:2": 1800,
  lighthouse: 900,
  "castle-island": 9000,
  mountains: 20000,
  ground: 11000,
  // The district's own budget (config/districts/shared.ts) less its shell.
  park: 30000,
  garden: 45000,
  treehouse: 3500,
};

/** The caps the procedural fallbacks had before the models (docs/adr/0017). */
const FALLBACK_TRIANGLE_CAP: Record<string, number> = {
  "fountain (procedural)": 1200,
  "tree:round (procedural)": 5000,
  "tree:cypress (procedural)": 3000,
  "tree:pine (procedural)": 600,
  "far-tree:round (procedural)": 100,
  "far-tree:pine (procedural)": 100,
  "bush (procedural)": 600,
  "flower-bush (procedural)": 1000,
  "fence (procedural)": 400,
  "sailboat (procedural)": 400,
  "castle-island (procedural)": 3000,
  "market-stalls (procedural)": 200,
  "lantern (procedural)": 200,
  "clutter (procedural)": 7500,
};

/** Every builder under test: the real ones and the procedural fallbacks. */
const ALL_BUILDERS: Record<string, () => Group> = { ...BUILDERS, ...FALLBACKS };
const ALL_CAPS: Record<string, number> = { ...BUILDER_TRIANGLE_CAP, ...FALLBACK_TRIANGLE_CAP };

describe("houses stay within the budget", () => {
  for (const house of WORLD_HOUSE_LIST) {
    it(`${house.id}: triangles, meshes and materials`, () => {
      const stats = countStats(buildHouse(house));
      expect(stats.triangles).toBeLessThanOrEqual(BUDGET.house.triangles);
      expect(stats.meshes).toBeLessThanOrEqual(BUDGET.house.meshes);
      expect(stats.materials).toBeLessThanOrEqual(BUDGET.house.materials);
    });
  }
});

describe("small builders stay within their caps", () => {
  for (const [name, cap] of Object.entries(ALL_CAPS)) {
    it(`${name} <= ${cap} triangles`, () => {
      const build = ALL_BUILDERS[name];
      expect(build).toBeDefined();
      const stats = countStats((build as () => Group)());
      expect(stats.triangles).toBeGreaterThan(0);
      expect(stats.triangles).toBeLessThanOrEqual(cap);
    });
  }
});

describe("builder contract", () => {
  for (const [name, build] of Object.entries(ALL_BUILDERS)) {
    describe(name, () => {
      const group = build();

      it("has scale 1 at the origin and a name", () => {
        expect(group.name).not.toBe("");
        expect(group.scale.toArray()).toEqual([1, 1, 1]);
        expect(group.position.toArray()).toEqual([0, 0, 0]);
      });

      it("uses one material per mesh, never an array", () => {
        for (const mesh of meshesOf(group)) {
          expect(Array.isArray(mesh.material)).toBe(false);
          expect(mesh.name).not.toBe("");
        }
      });

      it("merged meshes carry exactly position, normal, uv and color", () => {
        for (const mesh of contractMeshes(group)) {
          const geometry = mesh.geometry;
          expect(Object.keys(geometry.attributes).sort()).toEqual([...PART_ATTRIBUTES].sort());
          const count = geometry.getAttribute("position").count;
          for (const attribute of PART_ATTRIBUTES) {
            expect(geometry.getAttribute(attribute).count).toBe(count);
          }
        }
      });

      it("has finite positions, normals, uvs and colours, and valid indices", () => {
        for (const mesh of contractMeshes(group)) {
          const geometry = mesh.geometry;
          const count = geometry.getAttribute("position").count;
          for (const attribute of PART_ATTRIBUTES) {
            const { array } = geometry.getAttribute(attribute);
            expect(nonFiniteCount(array), `${mesh.name} ${attribute}`).toBe(0);
          }
          if (geometry.index) {
            let highest = -1;
            for (let i = 0; i < geometry.index.count; i += 1) {
              highest = Math.max(highest, geometry.index.getX(i));
            }
            expect(highest, mesh.name).toBeLessThan(count);
          }
          expect(count % 3).toBe(0);
        }
      });

      it("winds every triangle the way its normals point", () => {
        const a = new Vector3();
        const b = new Vector3();
        const c = new Vector3();
        const n = new Vector3();
        for (const mesh of contractMeshes(group)) {
          const position = mesh.geometry.getAttribute("position");
          const normal = mesh.geometry.getAttribute("normal");
          let wrong = 0;
          for (let i = 0; i < position.count; i += 3) {
            a.fromBufferAttribute(position, i);
            b.fromBufferAttribute(position, i + 1);
            c.fromBufferAttribute(position, i + 2);
            const face = b.sub(a).cross(c.sub(a));
            if (face.length() < 1e-9) continue;
            n.fromBufferAttribute(normal, i)
              .add(new Vector3().fromBufferAttribute(normal, i + 1))
              .add(new Vector3().fromBufferAttribute(normal, i + 2));
            if (face.dot(n) <= 0) wrong += 1;
          }
          expect({ mesh: mesh.name, wrong }).toEqual({ mesh: mesh.name, wrong: 0 });
        }
      });
    });
  }
});

describe("house contract", () => {
  for (const house of WORLD_HOUSE_LIST) {
    describe(house.id, () => {
      const group = buildHouse(house);

      it("is named and has the named meshes, anchors and a door on a hinge pivot", () => {
        expect(group.name).toBe(houseGroupName(house.id));
        for (const name of MESH_NAMES) {
          expect(group.getObjectByName(name), name).toBeInstanceOf(Mesh);
        }
        for (const anchor of HOUSE_ANCHORS) {
          const object = group.getObjectByName(anchor);
          expect(object, anchor).toBeDefined();
          expect(object?.children).toHaveLength(0);
        }
        expect(group.getObjectByName("door")?.parent?.name).toBe("door-pivot");
      });

      it("has exactly the six contract meshes", () => {
        expect(
          meshesOf(group)
            .map((m) => m.name)
            .sort(),
        ).toEqual([...MESH_NAMES].sort());
      });

      it("sits inside its footprint plus roof, jetty and step overhangs, facing +z", () => {
        const box = new Box3().setFromObject(group);
        const margin = HOUSE.roof.eaveOverhang + HOUSE.roof.gableOverhang + HOUSE.jetty.overhang;
        expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
        expect(box.min.x).toBeGreaterThanOrEqual(-house.footprint.width / 2 - margin);
        expect(box.max.x).toBeLessThanOrEqual(house.footprint.width / 2 + margin);
        expect(box.min.z).toBeGreaterThanOrEqual(-house.footprint.depth / 2 - margin);
        expect(box.max.z).toBeLessThanOrEqual(house.footprint.depth / 2 + margin);
        // The door leaf is on the front side.
        const door = new Box3().setFromObject(group.getObjectByName("door") as Object3D);
        expect(door.min.z).toBeGreaterThan(house.footprint.depth / 2);
      });

      it("keeps the label above the roof", () => {
        const roof = new Box3().setFromObject(group.getObjectByName("roof") as Object3D);
        const label = group.getObjectByName(ANCHORS.label) as Object3D;
        expect(label.position.y).toBeGreaterThan(roof.max.y);
      });

      it("is deterministic for a seed and changes with it", () => {
        expect(positionHash(buildHouse(house))).toBe(positionHash(buildHouse(house)));
        // The seed varies the brightness of the window panes: compare their colours.
        const colours = (g: Group) =>
          Array.from(
            (g.getObjectByName("glass") as Mesh).geometry.getAttribute("color").array,
          ).join(",");
        const other = createHouse(
          { ...houseOptions(house), seed: houseOptions(house).seed + 1 },
          mats,
        );
        expect(colours(buildHouse(house))).toBe(colours(buildHouse(house)));
        expect(colours(other)).not.toBe(colours(buildHouse(house)));
      });
    });
  }

  it("door anchors, once the house is placed, land on doorPoint and doorApproachPoint", () => {
    const world = new Group();
    for (const house of WORLD_HOUSE_LIST) {
      const group = buildHouse(house);
      group.position.set(house.position.x, house.position.y, house.position.z);
      group.rotation.y = (house.yawDeg / 180) * Math.PI;
      world.add(group);
    }
    world.updateMatrixWorld(true);
    for (const house of WORLD_HOUSE_LIST) {
      const group = world.getObjectByName(houseGroupName(house.id)) as Object3D;
      const door = group.getObjectByName(ANCHORS.door) as Object3D;
      const front = group.getObjectByName(ANCHORS.doorFront) as Object3D;
      const doorWorld = door.getWorldPosition(new Vector3());
      const frontWorld = front.getWorldPosition(new Vector3());
      expect(doorWorld.x).toBeCloseTo(house.doorPoint.x, 6);
      expect(doorWorld.y).toBeCloseTo(house.doorPoint.y, 6);
      expect(doorWorld.z).toBeCloseTo(house.doorPoint.z, 6);
      expect(frontWorld.x).toBeCloseTo(house.doorApproachPoint.x, 6);
      expect(frontWorld.y).toBeCloseTo(house.doorApproachPoint.y, 6);
      expect(frontWorld.z).toBeCloseTo(house.doorApproachPoint.z, 6);
      expect(frontWorld.distanceTo(doorWorld)).toBeCloseTo(DOOR_FRONT_DISTANCE, 6);

      // The door leaf stands right at the doorway: its box contains a point just in front of the door.
      const leaf = new Box3().setFromObject(group.getObjectByName("door") as Object3D);
      const leafCentre = leaf.getCenter(new Vector3());
      expect(leafCentre.distanceTo(doorWorld)).toBeLessThan(HOUSE.door.height);
    }
  });
});

describe("determinism", () => {
  it("the same seed gives the same trees, a different seed a different crown", () => {
    const hash = (seed: number) => positionHash(createTree({ kind: "round", seed }, mats));
    expect(hash(1)).toBe(hash(1));
    expect(hash(1)).not.toBe(hash(2));
  });

  it("builders that use no seed are repeatable", () => {
    for (const name of ["ground", "mountains", "castle-island", "lighthouse", "fountain"]) {
      const build = BUILDERS[name] as () => Group;
      expect(positionHash(build())).toBe(positionHash(build()));
    }
  });
});

describe("ground", () => {
  const ground = createGround(mats);

  it("has an invisible raycast plane that still gets hit on land and misses the sea", () => {
    const pick = ground.getObjectByName("ground-pick") as Mesh;
    expect(pick).toBeInstanceOf(Mesh);
    expect(pick.visible).toBe(false);
    // The plaza, the quay, the far land and the beach (its own material, for the night tint).
    expect(countStats(ground).meshes).toBe(4);

    ground.updateMatrixWorld(true);
    const raycaster = new Raycaster();
    const heightAt = (x: number, z: number): number | null => {
      raycaster.set(new Vector3(x, RAY_HEIGHT, z), new Vector3(0, -1, 0));
      const [hit] = raycaster.intersectObject(pick);
      return hit ? hit.point.y : null;
    };
    expect(heightAt(0, 6)).toBeCloseTo(0);
    expect(heightAt(-30, -30)).toBeCloseTo(0);
    expect(heightAt(PIER.startX + PIER_REACH, PIER.z)).toBeNull();
  });
});
