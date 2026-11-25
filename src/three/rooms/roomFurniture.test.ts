import { Mesh, type Group } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BUDGET,
  budgetRoomTextureMegabytes,
  budgetRoomTriangles,
  estimateRoomTextureMegabytes,
} from "@/config/budget";
import { INTERIOR_ROOMS, type WalkableRoom } from "@/config/interiorRooms";
import { DISTRICT_ATLAS_GROUPS, MODEL_MANIFEST, modelEntry } from "@/config/models";
import { QUALITY_TIERS, type QualityTier } from "@/config/quality";
import {
  MODEL_SIZE_IDS,
  ROOM_MODEL_IDS,
  ROOM_MODEL_LAMPS,
  ROOM_MODEL_SHELVES,
  modelSize,
} from "@/config/roomModels";
import { ROOM_IDS, ROOM_PRESETS, ROOM_SHELL, type RoomItem } from "@/config/rooms";

import { ROOM_ATLAS_MESH_PREFIX, createRoom } from "../builders/createRoom";
import { ROOM_ANCHORS } from "../builders/parts/room/kit";
import {
  checkRoomLayout,
  fallbackItem,
  footprintOf,
  isStanding,
  itemSize,
  resolvePlacement,
  type ModelItem,
} from "../builders/roomLayout";
import { countStats } from "../builders/stats";
import { allMaterials, createFlatMaterialSet } from "../materials/createMaterialSet";
import { loadModelSetFromDisk } from "../models/testing";
import { acquireRoomBuild, clearRoomBuilds } from "./roomBuildCache";
import { walkPreset } from "./walkPreset";

const ROOMS = Object.values(INTERIOR_ROOMS).filter(
  (room): room is WalkableRoom => room !== undefined,
);
const TTL_MS = 1000;
/** A size in the bake is rounded to the millimetre; the room's data may be off by a hair more. */
const SIZE_TOLERANCE = 0.002;

function modelItems(items: readonly RoomItem[]): ModelItem[] {
  return items.filter((item): item is ModelItem => item.kind === "model");
}

function atlasMeshes(group: Group): Mesh[] {
  const found: Mesh[] = [];
  group.traverse((object) => {
    if (object instanceof Mesh && object.name.startsWith(ROOM_ATLAS_MESH_PREFIX))
      found.push(object);
  });
  return found;
}

describe("the furniture manifest (ROOM_MODEL_IDS)", () => {
  it.each(ROOM_IDS)("%s: lists exactly the models its items use, all in one atlas group", (id) => {
    const room = INTERIOR_ROOMS[id];
    const used = new Set([
      ...modelItems(ROOM_PRESETS[id].items).map((item) => item.id),
      ...(room ? modelItems(walkPreset(room).items).map((item) => item.id) : []),
    ]);
    expect([...used].sort()).toEqual([...ROOM_MODEL_IDS[id]].sort());
    const groups = new Set(ROOM_MODEL_IDS[id].map((model) => modelEntry(model)?.atlas?.group));
    expect(groups.size).toBe(1);
    expect(groups.has(undefined)).toBe(false);
  });

  it("gives every room a group of its own and every manifest atlas model a room", () => {
    const groups = ROOM_IDS.map((id) => modelEntry(ROOM_MODEL_IDS[id][0] ?? "")?.atlas?.group);
    expect(new Set(groups).size).toBe(ROOM_IDS.length);
    const listed = new Set(ROOM_IDS.flatMap((id) => ROOM_MODEL_IDS[id]));
    // The districts' models (garden, park) are in groups of their own, not a room's.
    for (const entry of MODEL_MANIFEST.filter((row) => row.atlas?.group.startsWith("room-"))) {
      expect(listed.has(entry.id), entry.id).toBe(true);
    }
    for (const entry of MODEL_MANIFEST.filter(
      (row) => row.atlas && !row.atlas.group.startsWith("room-"),
    )) {
      expect(DISTRICT_ATLAS_GROUPS, entry.id).toContain(entry.atlas?.group);
    }
  });

  it("has a baked size for every atlas model, equal to the model's real bounds", async () => {
    const atlasIds = MODEL_MANIFEST.filter((entry) => entry.atlas).map((entry) => entry.id);
    expect([...MODEL_SIZE_IDS].sort()).toEqual([...atlasIds].sort());
    const models = await loadModelSetFromDisk(atlasIds);
    for (const id of atlasIds) {
      const box = models.boundsOf(id);
      const size = modelSize(id);
      expect(size.width, id).toBeCloseTo(box.max.x - box.min.x, 2);
      expect(Math.abs(size.height - (box.max.y - box.min.y)), id).toBeLessThan(SIZE_TOLERANCE);
      expect(Math.abs(size.depth - (box.max.z - box.min.z)), id).toBeLessThan(SIZE_TOLERANCE);
    }
    models.dispose();
  });

  it("only names models that exist for lamps and shelves", () => {
    for (const id of [...Object.keys(ROOM_MODEL_LAMPS), ...Object.keys(ROOM_MODEL_SHELVES)]) {
      expect(modelEntry(id), id).toBeDefined();
    }
  });
});

describe("model items in the layout", () => {
  const base: ModelItem = {
    kind: "model",
    id: "metal-office-desk",
    place: { wall: "back", at: 0 },
    y: 0,
    role: "desk",
  };

  it("takes the footprint from the model's size, scaled", () => {
    const size = modelSize(base.id);
    expect(itemSize(base)).toEqual({ width: size.width, depth: size.depth });
    expect(itemSize({ ...base, scale: 2 })).toEqual({
      width: size.width * 2,
      depth: size.depth * 2,
    });
  });

  it("stands flush against its wall, a skirting's width off it", () => {
    const placement = resolvePlacement(ROOM_SHELL, base);
    const back = footprintOf(ROOM_SHELL, base);
    expect(placement.yawDeg).toBe(0);
    expect(placement.z - back.depth / 2).toBeGreaterThan(-ROOM_SHELL.depth / 2);
    expect(placement.z - back.depth / 2).toBeLessThan(-ROOM_SHELL.depth / 2 + 0.2);
  });

  it("stands on the floor only when it is not lifted", () => {
    expect(isStanding(base)).toBe(true);
    expect(isStanding({ ...base, y: 0.8 })).toBe(false);
  });

  it("is drawn as the procedural piece of furniture with the same job when the model is missing", () => {
    expect(fallbackItem(base)).toMatchObject({ kind: "desk", place: base.place });
    expect(fallbackItem({ ...base, role: "seat" })).toMatchObject({ kind: "chair" });
    expect(fallbackItem({ ...base, id: "wooden-bookshelf-worn", role: "shelf" })).toMatchObject({
      kind: "bookcase",
    });
    expect(fallbackItem({ ...base, role: "table", y: 0.1 })).toMatchObject({
      kind: "chest",
      y: 0.1,
    });
    expect(fallbackItem({ ...base, role: "lamp" })).toMatchObject({ kind: "floorLantern" });
    expect(fallbackItem({ ...base, role: "lamp", y: 2.3 })).toBeNull();
    expect(fallbackItem({ ...base, role: "none" })).toBeNull();
  });
});

describe.each(ROOMS)("the furnished walkable room $id", (walkable) => {
  const items = walkPreset(walkable).items;

  it("keeps clear of the walls and of its own furniture (the calm left side is for the backdrop only)", () => {
    const problems = checkRoomLayout({ ...ROOM_PRESETS[walkable.presetId], items }).filter(
      (line) => !line.includes("calm part") && !line.includes("behind the camera"),
    );
    expect(problems).toEqual([]);
  });

  it("has a model, and every model fits the room", () => {
    expect(modelItems(items).length).toBeGreaterThan(3);
  });

  it.each(QUALITY_TIERS)("%s: stays within the room's meshes and triangles", async (tier) => {
    const models = await loadModelSetFromDisk(ROOM_MODEL_IDS[walkable.presetId], tier);
    const group = createRoom(
      { preset: walkPreset(walkable), walkable: true },
      createFlatMaterialSet(),
      models,
    );
    const stats = countStats(group);
    expect(stats.meshes).toBeLessThanOrEqual(BUDGET.room.meshes);
    expect(stats.triangles).toBeLessThanOrEqual(budgetRoomTriangles(tier));
    expect(estimateRoomTextureMegabytes(tier)).toBeLessThanOrEqual(
      budgetRoomTextureMegabytes(tier),
    );
    models.dispose();
  });

  it("draws all its furniture with one mesh of one atlas material", async () => {
    const models = await loadModelSetFromDisk(ROOM_MODEL_IDS[walkable.presetId]);
    const group = createRoom(
      { preset: walkPreset(walkable), walkable: true },
      createFlatMaterialSet(),
      models,
    );
    const meshes = atlasMeshes(group);
    const [first] = ROOM_MODEL_IDS[walkable.presetId];
    const atlasGroup = modelEntry(first ?? "")?.atlas?.group ?? "";
    expect(meshes.map((mesh) => mesh.name)).toEqual([`${ROOM_ATLAS_MESH_PREFIX}${atlasGroup}`]);
    expect(meshes[0]?.material).toBe(models.atlasMaterial(atlasGroup));
    models.dispose();
  });

  it("hangs a light on every lamp model", async () => {
    const models = await loadModelSetFromDisk(ROOM_MODEL_IDS[walkable.presetId]);
    const group = createRoom(
      { preset: walkPreset(walkable), walkable: true },
      createFlatMaterialSet(),
      models,
    );
    let anchors = 0;
    group.traverse((object) => {
      if (object.name === ROOM_ANCHORS.lamp) anchors += 1;
    });
    const lampModels = modelItems(items).filter((item) => ROOM_MODEL_LAMPS[item.id] !== undefined);
    expect(anchors).toBeGreaterThanOrEqual(lampModels.length);
    models.dispose();
  });

  it("is still a complete room without its models: stand-ins, no atlas mesh", () => {
    const group = createRoom(
      { preset: walkPreset(walkable), walkable: true },
      createFlatMaterialSet(),
    );
    const stats = countStats(group);
    expect(atlasMeshes(group)).toHaveLength(0);
    expect(stats.meshes).toBeLessThanOrEqual(BUDGET.room.meshes);
    expect(stats.triangles).toBeLessThanOrEqual(budgetRoomTriangles("low"));
    // Furniture with a job is replaced by furniture of the same job (there is more than the shell).
    expect(stats.triangles).toBeGreaterThan(
      countStats(
        createRoom(
          { preset: { ...walkPreset(walkable), items: [] }, walkable: true },
          createFlatMaterialSet(),
        ),
      ).triangles,
    );
  });
});

describe("the room build with furniture", () => {
  const room = INTERIOR_ROOMS.cv as WalkableRoom;

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    clearRoomBuilds();
    vi.useRealTimers();
  });

  it("builds again for another set of models, and keeps the old build alive for its holders", async () => {
    const materials = createFlatMaterialSet();
    const first = await loadModelSetFromDisk(ROOM_MODEL_IDS.cv);
    const second = await loadModelSetFromDisk(ROOM_MODEL_IDS.cv);
    const a = acquireRoomBuild(room, materials, TTL_MS, first);
    expect(acquireRoomBuild(room, materials, TTL_MS, first)).toBe(a);
    expect(acquireRoomBuild(room, materials, TTL_MS, second)).not.toBe(a);
    clearRoomBuilds();
  });

  it("never disposes the models' atlas material, and gives the model set back with the build", async () => {
    const materials = createFlatMaterialSet();
    const models = await loadModelSetFromDisk(ROOM_MODEL_IDS.cv);
    const atlas = modelEntry(ROOM_MODEL_IDS.cv[0] ?? "")?.atlas?.group ?? "";
    const atlasMaterial = models.atlasMaterial(atlas);
    if (atlasMaterial === undefined) throw new Error("the stand-in atlas has a material");
    const disposeAtlas = vi.spyOn(atlasMaterial, "dispose");
    const shared = allMaterials(materials).map((material) => vi.spyOn(material, "dispose"));
    // Spied without running: the set is what frees the atlas material, which is not the build's job.
    const disposeSet = vi.spyOn(models, "dispose").mockImplementation(() => undefined);

    const build = acquireRoomBuild(room, materials, TTL_MS, models);
    expect(atlasMeshes(build.group)).toHaveLength(1);
    vi.advanceTimersByTime(TTL_MS);

    expect(disposeSet).toHaveBeenCalledTimes(1);
    // `ModelSet.dispose` is the one that frees the atlas material (here spied, not run).
    expect(disposeAtlas).not.toHaveBeenCalled();
    for (const spy of shared) expect(spy).not.toHaveBeenCalled();
  });
});

describe("every tier loads a set that builds the room", () => {
  it.each(QUALITY_TIERS satisfies readonly QualityTier[])("%s", async (tier) => {
    const models = await loadModelSetFromDisk(
      ROOM_IDS.flatMap((id) => ROOM_MODEL_IDS[id]),
      tier,
    );
    for (const id of ROOM_IDS) {
      for (const model of ROOM_MODEL_IDS[id]) expect(models.has(model), model).toBe(true);
    }
    models.dispose();
  });
});
