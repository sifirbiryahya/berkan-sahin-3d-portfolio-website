import { Box3, Mesh, Vector3, type Object3D } from "three";
import { describe, expect, it } from "vitest";

import { ROOM_MODEL_IDS } from "@/config/roomModels";
import { ROOM_IDS, ROOM_PRESETS, ROOM_SHELL, type RoomItem } from "@/config/rooms";
import { PART_ATTRIBUTES } from "@/three/geometry/attributes";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { ROOM_ATLAS_MESH_PREFIX, createRoom } from "./createRoom";
import { ROOM_ANCHORS } from "./parts/room/kit";
import { windowPlantSpots } from "./parts/room/window";
import { countStats } from "./stats";
import { meshesOf, nonFiniteCount, positionHash } from "./testing";

const mats = createFlatMaterialSet();
/** The furniture of every room (the real baked files; stand-in pictures), as the offline render has it. */
const models = await loadModelSetFromDisk(ROOM_IDS.flatMap((id) => ROOM_MODEL_IDS[id]));

/** A regression alarm per room (not a design limit): the rooms are drawn once, offline. */
const ROOM_TRIANGLE_CAP = 60_000;
const ROOM_MESH_CAP = 24;
const ROOM_MATERIAL_CAP = 12;
const MIN_LAMPS = 2;
/** The share of a furniture mesh's triangles that may wind against their normals (simplified double-sided sources). */
const ATLAS_WRONG_WINDING_SHARE = 0.03;
/** Bands and trim stand a hair outside the thing they wrap. */
const FIT = 0.02;

describe.each(ROOM_IDS)("room %s", (id) => {
  const preset = ROOM_PRESETS[id];
  const room = createRoom({ preset }, mats, models);

  it("is named, scale 1 at the origin, and stays within its caps", () => {
    expect(room.name).toBe(`room:${id}`);
    expect(room.scale.toArray()).toEqual([1, 1, 1]);
    expect(room.position.toArray()).toEqual([0, 0, 0]);
    const stats = countStats(room);
    expect(stats.triangles).toBeGreaterThan(0);
    expect(stats.triangles).toBeLessThanOrEqual(ROOM_TRIANGLE_CAP);
    expect(stats.meshes).toBeLessThanOrEqual(ROOM_MESH_CAP);
    expect(stats.materials).toBeLessThanOrEqual(ROOM_MATERIAL_CAP);
  });

  it("uses one material per mesh and carries exactly the merged attributes", () => {
    for (const mesh of meshesOf(room)) {
      expect(Array.isArray(mesh.material)).toBe(false);
      expect(mesh.name).not.toBe("");
      expect(Object.keys(mesh.geometry.attributes).sort()).toEqual([...PART_ATTRIBUTES].sort());
    }
  });

  it("has finite vertex data and winds every triangle the way its normals point", () => {
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const n = new Vector3();
    const m = new Vector3();
    for (const mesh of meshesOf(room)) {
      const position = mesh.geometry.getAttribute("position");
      const normal = mesh.geometry.getAttribute("normal");
      for (const attribute of PART_ATTRIBUTES) {
        const { array } = mesh.geometry.getAttribute(attribute);
        expect(nonFiniteCount(array), `${mesh.name} ${attribute}`).toBe(0);
      }
      let wrong = 0;
      let triangles = 0;
      for (let i = 0; i < position.count; i += 3) {
        a.fromBufferAttribute(position, i);
        b.fromBufferAttribute(position, i + 1);
        c.fromBufferAttribute(position, i + 2);
        const face = b.sub(a).cross(c.sub(a));
        if (face.length() < 1e-9) continue;
        triangles += 1;
        n.fromBufferAttribute(normal, i)
          .add(m.fromBufferAttribute(normal, i + 1))
          .add(m.fromBufferAttribute(normal, i + 2));
        if (face.dot(n) <= 0) wrong += 1;
      }
      // The furniture models are simplified double-sided surfaces: a few of their triangles face
      // against their normals (their material is double-sided); everything else is exact.
      const allowed = mesh.name.startsWith(ROOM_ATLAS_MESH_PREFIX)
        ? Math.ceil(triangles * ATLAS_WRONG_WINDING_SHARE)
        : 0;
      expect(wrong, mesh.name).toBeLessThanOrEqual(allowed);
    }
  });

  it("keeps everything inside the room box (plus the window's painted view behind the wall)", () => {
    const box = new Box3();
    const halfW = ROOM_SHELL.width / 2 + ROOM_SHELL.wallThickness + 0.5;
    const halfD = ROOM_SHELL.depth / 2 + ROOM_SHELL.wallThickness + 0.5;
    for (const mesh of meshesOf(room)) {
      if (mesh.name === "glass") continue;
      box.setFromObject(mesh);
      expect(box.min.y, mesh.name).toBeGreaterThanOrEqual(-FIT);
      expect(box.max.y, mesh.name).toBeLessThanOrEqual(ROOM_SHELL.height + FIT);
      expect(box.min.x, mesh.name).toBeGreaterThanOrEqual(-halfW);
      expect(box.max.x, mesh.name).toBeLessThanOrEqual(halfW);
      expect(box.min.z, mesh.name).toBeGreaterThanOrEqual(-halfD);
      expect(box.max.z, mesh.name).toBeLessThanOrEqual(halfD);
    }
  });

  it("marks its lanterns with lamp anchors inside the room", () => {
    const anchors: Object3D[] = [];
    room.traverse((object) => {
      if (object.name === ROOM_ANCHORS.lamp) anchors.push(object);
    });
    expect(anchors.length).toBeGreaterThanOrEqual(MIN_LAMPS);
    for (const anchor of anchors) {
      expect(Math.abs(anchor.position.x)).toBeLessThan(ROOM_SHELL.width / 2);
      expect(Math.abs(anchor.position.z)).toBeLessThan(ROOM_SHELL.depth / 2);
      expect(anchor.position.y).toBeGreaterThan(0);
      expect(anchor.position.y).toBeLessThan(ROOM_SHELL.height);
    }
  });

  it("casts shadows from solid meshes but not from the glowing glass", () => {
    const glass = room.getObjectByName("glass");
    if (glass !== undefined) {
      expect(glass).toBeInstanceOf(Mesh);
      if (glass instanceof Mesh) expect(glass.castShadow).toBe(false);
    }
    const timber = room.getObjectByName("timber");
    expect(timber).toBeInstanceOf(Mesh);
    if (!(timber instanceof Mesh)) return;
    expect(timber.castShadow).toBe(true);
    expect(timber.receiveShadow).toBe(true);
  });

  it("has one bloom colour for every window plant spot", () => {
    for (const item of preset.items) {
      if (item.kind !== "window") continue;
      expect(windowPlantSpots(item)).toHaveLength(item.plants.length);
    }
  });

  it("is deterministic and the seed changes the books", () => {
    expect(positionHash(createRoom({ preset }, mats, models))).toBe(positionHash(room));
    const other = createRoom({ preset: { ...preset, seed: preset.seed + 1 } }, mats, models);
    expect(positionHash(other)).not.toBe(positionHash(room));
  });
});

describe("clutter in a room", () => {
  const base = ROOM_PRESETS.about;
  const roomWith = (items: readonly RoomItem[]) => createRoom({ preset: { ...base, items } }, mats);
  const sack: RoomItem = { kind: "sack", place: { x: 3, z: -2, yawDeg: 0 }, scale: 1 };
  const barrel: RoomItem = { kind: "barrel", place: { x: 3, z: -2, yawDeg: 0 }, scale: 1 };

  it("keeps the sacks of a room that has nothing else of the clutter", () => {
    const clutter = roomWith([sack]).getObjectByName("clutter");
    expect(clutter).toBeDefined();
    const names = clutter ? meshesOf(clutter).map((mesh) => mesh.name) : [];
    expect(names).toEqual(["cloth"]);
  });

  it("builds a wood batch when there are barrels", () => {
    const clutter = roomWith([barrel]).getObjectByName("clutter");
    expect(clutter).toBeDefined();
    const names = clutter ? meshesOf(clutter).map((mesh) => mesh.name) : [];
    expect(names).toContain("wood");
  });

  it("adds no clutter group when the preset has none", () => {
    const room = roomWith([]);
    expect(room.getObjectByName("clutter")).toBeUndefined();
    expect(roomWith([sack]).children.length).toBeGreaterThan(room.children.length);
  });
});

describe("rooms differ from each other", () => {
  it("every room has its own geometry", () => {
    const hashes = ROOM_IDS.map((id) =>
      positionHash(createRoom({ preset: ROOM_PRESETS[id] }, mats)),
    );
    expect(new Set(hashes).size).toBe(ROOM_IDS.length);
  });
});
