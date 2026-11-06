import { Box3, Vector3, type Mesh, type Object3D } from "three";
import { describe, expect, it } from "vitest";

import { ROOM_IDS, ROOM_PRESETS, ROOM_SHELL } from "@/config/rooms";
import { PART_ATTRIBUTES } from "@/three/geometry/attributes";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { createRoom } from "./createRoom";
import { ROOM_ANCHORS } from "./parts/room/kit";
import { countStats } from "./stats";
import { meshesOf, positionHash } from "./testing";

const mats = createFlatMaterialSet();

/** A regression alarm per room (not a design limit): the rooms are drawn once, offline. */
const ROOM_TRIANGLE_CAP = 60_000;
const ROOM_MESH_CAP = 24;
const ROOM_MATERIAL_CAP = 12;
const MIN_LAMPS = 2;
/** Bands and trim stand a hair outside the thing they wrap. */
const FIT = 0.02;

describe.each(ROOM_IDS)("room %s", (id) => {
  const preset = ROOM_PRESETS[id];
  const room = createRoom({ preset }, mats);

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
        for (const value of mesh.geometry.getAttribute(attribute).array) {
          expect(Number.isFinite(value)).toBe(true);
        }
      }
      let wrong = 0;
      for (let i = 0; i < position.count; i += 3) {
        a.fromBufferAttribute(position, i);
        b.fromBufferAttribute(position, i + 1);
        c.fromBufferAttribute(position, i + 2);
        const face = b.sub(a).cross(c.sub(a));
        if (face.length() < 1e-9) continue;
        n.fromBufferAttribute(normal, i)
          .add(m.fromBufferAttribute(normal, i + 1))
          .add(m.fromBufferAttribute(normal, i + 2));
        if (face.dot(n) <= 0) wrong += 1;
      }
      expect({ mesh: mesh.name, wrong }).toEqual({ mesh: mesh.name, wrong: 0 });
    }
  });

  it("keeps everything inside the room box (plus the window's painted view behind the wall)", () => {
    const box = new Box3();
    const halfW = ROOM_SHELL.width / 2 + ROOM_SHELL.wallThickness + 0.5;
    for (const mesh of meshesOf(room)) {
      if (mesh.name === "glass") continue;
      box.setFromObject(mesh);
      expect(box.min.y, mesh.name).toBeGreaterThanOrEqual(-FIT);
      expect(box.max.y, mesh.name).toBeLessThanOrEqual(ROOM_SHELL.height + FIT);
      expect(box.min.x, mesh.name).toBeGreaterThanOrEqual(-halfW);
      expect(box.max.x, mesh.name).toBeLessThanOrEqual(halfW);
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
    const glass = room.getObjectByName("glass") as Mesh | undefined;
    expect(glass?.castShadow ?? false).toBe(false);
    const timber = room.getObjectByName("timber") as Mesh;
    expect(timber.castShadow).toBe(true);
    expect(timber.receiveShadow).toBe(true);
  });

  it("is deterministic and the seed changes the books", () => {
    expect(positionHash(createRoom({ preset }, mats))).toBe(positionHash(room));
    const other = createRoom({ preset: { ...preset, seed: preset.seed + 1 } }, mats);
    expect(positionHash(other)).not.toBe(positionHash(room));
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
