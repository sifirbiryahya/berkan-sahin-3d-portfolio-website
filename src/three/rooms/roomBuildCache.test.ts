import { Mesh, type BufferGeometry, type Group } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BUDGET,
  budgetRoomTextureMegabytes,
  budgetRoomTriangles,
  estimateRoomTextureMegabytes,
} from "@/config/budget";
import { INTERIOR_ROOMS, ROOM_LIGHT, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";

import { ROOM_ANCHORS } from "../builders/parts/room/kit";
import { countStats } from "../builders/stats";
import { allMaterials, createFlatMaterialSet } from "../materials/createMaterialSet";
import { acquireRoomBuild, cachedRoomBuilds, clearRoomBuilds } from "./roomBuildCache";

const room = INTERIOR_ROOMS.cv as WalkableRoom;
const TTL_MS = 1000;
/**
 * The budget of a walkable room (docs/adr/0013): the geometry the room itself adds. The room is built
 * the same on every tier, so it is held to the strictest cap (the low tier's).
 */
const WALKABLE_TRIANGLE_CAP = budgetRoomTriangles("low");
const WALKABLE_MESH_CAP = BUDGET.room.meshes;

function geometries(build: { group: Group }) {
  const found: BufferGeometry[] = [];
  build.group.traverse((object) => {
    if (object instanceof Mesh) found.push(object.geometry);
  });
  return found;
}

describe("roomBuildCache", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    clearRoomBuilds();
    vi.useRealTimers();
  });

  it("builds the walkable room closed all round, the lamps marked, within its caps", () => {
    const build = acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);
    const stats = countStats(build.group);
    let lamps = 0;
    let highest = 0;
    let frontmost = -Infinity;
    build.group.traverse((object) => {
      if (object.name === ROOM_ANCHORS.lamp) lamps += 1;
      if (!(object instanceof Mesh)) return;
      object.geometry.computeBoundingBox();
      const box = object.geometry.boundingBox;
      if (object.name === "planks") highest = Math.max(highest, box?.max.y ?? 0);
      if (object.name === "plaster") frontmost = Math.max(frontmost, box?.max.z ?? -Infinity);
    });

    expect(stats.triangles).toBeGreaterThan(0);
    expect(stats.triangles).toBeLessThanOrEqual(WALKABLE_TRIANGLE_CAP);
    expect(stats.meshes).toBeLessThanOrEqual(WALKABLE_MESH_CAP);
    expect(lamps).toBeGreaterThan(0);
    // The planks are the floor and the ceiling; the plaster reaches the front wall (docs/adr/0014).
    expect(highest).toBeCloseTo(ROOM_SHELL.height, 3);
    expect(frontmost).toBeGreaterThanOrEqual(ROOM_SHELL.depth / 2);
  });

  it.each(Object.values(INTERIOR_ROOMS))(
    "$id: the room, its plants and furniture included, stays within the room's caps",
    (walkable) => {
      if (walkable === undefined) return;
      const stats = countStats(acquireRoomBuild(walkable, createFlatMaterialSet(), TTL_MS).group);

      expect(stats.triangles).toBeLessThanOrEqual(WALKABLE_TRIANGLE_CAP);
      expect(stats.meshes).toBeLessThanOrEqual(WALKABLE_MESH_CAP);
    },
  );

  it("keeps the room's lights within its budget on every tier", () => {
    // Sky light and the window's sun always; the lamps are the tier's.
    const FIXED_LIGHTS = 2;
    for (const lamps of Object.values(ROOM_LIGHT.lamps)) {
      expect(FIXED_LIGHTS + lamps).toBeLessThanOrEqual(BUDGET.room.lights);
    }
  });

  it("keeps the room view's texture memory, projection included, within its budget", () => {
    for (const tier of ["low", "medium", "high"] as const) {
      expect(estimateRoomTextureMegabytes(tier)).toBeLessThanOrEqual(
        budgetRoomTextureMegabytes(tier),
      );
      expect(estimateRoomTextureMegabytes(tier, "feed")).toBeLessThanOrEqual(
        budgetRoomTextureMegabytes(tier),
      );
    }
  });

  it("hands the same build to everyone who asks with the same materials", () => {
    const materials = createFlatMaterialSet();

    expect(acquireRoomBuild(room, materials, TTL_MS)).toBe(
      acquireRoomBuild(room, materials, TTL_MS),
    );
    expect(cachedRoomBuilds()).toBe(1);
  });

  it("frees a build nobody mounted after the time-to-live", () => {
    const build = acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);
    const dispose = vi.spyOn(geometries(build)[0] as BufferGeometry, "dispose");

    vi.advanceTimersByTime(TTL_MS - 1);
    expect(cachedRoomBuilds()).toBe(1);
    vi.advanceTimersByTime(1);
    expect(cachedRoomBuilds()).toBe(0);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("keeps a retained build past the time-to-live and frees it a tick after the last release", () => {
    const build = acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);
    const releaseA = build.retain();
    const releaseB = build.retain();

    vi.advanceTimersByTime(TTL_MS * 2);
    expect(cachedRoomBuilds()).toBe(1);
    releaseA();
    releaseA();
    vi.advanceTimersByTime(1);
    expect(cachedRoomBuilds()).toBe(1);
    releaseB();
    vi.advanceTimersByTime(1);
    expect(cachedRoomBuilds()).toBe(0);
  });

  it("survives a release that is followed by a retain in the same tick (StrictMode)", () => {
    const build = acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);
    const release = build.retain();
    release();
    build.retain();
    vi.advanceTimersByTime(TTL_MS * 2);

    expect(cachedRoomBuilds()).toBe(1);
  });

  it("never disposes the shared materials, only the room's geometry", () => {
    const materials = createFlatMaterialSet();
    const spies = allMaterials(materials).map((material) => vi.spyOn(material, "dispose"));
    const build = acquireRoomBuild(room, materials, TTL_MS);
    const geometry = vi.spyOn(geometries(build)[0] as BufferGeometry, "dispose");

    clearRoomBuilds();

    expect(geometry).toHaveBeenCalled();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("builds again for another material set without freeing the old build on the spot", () => {
    const first = acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);
    const release = first.retain();
    const dispose = vi.spyOn(geometries(first)[0] as BufferGeometry, "dispose");
    const second = acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);

    // The old one may still be on the screen (this happens while rendering): untouched.
    expect(second).not.toBe(first);
    expect(dispose).not.toHaveBeenCalled();
    expect(cachedRoomBuilds()).toBe(1);

    // It is freed once its last holder lets go, and the new build is not affected.
    release();
    vi.advanceTimersByTime(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(cachedRoomBuilds()).toBe(1);
    expect(acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS)).not.toBe(second);
  });

  it("frees a replaced build nobody held after its time-to-live", () => {
    const first = acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);
    const dispose = vi.spyOn(geometries(first)[0] as BufferGeometry, "dispose");
    acquireRoomBuild(room, createFlatMaterialSet(), TTL_MS);

    vi.advanceTimersByTime(TTL_MS);

    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
