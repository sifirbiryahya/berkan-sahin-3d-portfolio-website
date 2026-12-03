import {
  type BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  type Mesh,
  MeshStandardMaterial,
} from "three";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { MODEL_MANIFEST } from "@/config/models";

import { PART_ATTRIBUTES, paint, prepare } from "../geometry/attributes";
import { MeshBatch } from "../geometry/batch";
import { mergeOrThrow } from "../geometry/merge";

import { loadModels } from "./loadModels";
import type { ModelSet } from "./modelSet";
import { loadModelSetFromDisk } from "./testing";

let models: ModelSet;

beforeAll(async () => {
  models = await loadModelSetFromDisk();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ModelSet over the baked files", () => {
  it("has every model of the manifest", () => {
    for (const entry of MODEL_MANIFEST) expect(models.has(entry.id), entry.id).toBe(true);
    expect(models.has("no-such-model")).toBe(false);
  });

  it("turns quantized normals and colours (docs/adr/0023) into plain floats", () => {
    const quantized = MODEL_MANIFEST.filter((entry) => entry.quantize);
    expect(quantized.length).toBeGreaterThan(0);
    for (const entry of quantized) {
      const geometry = models.geometryOf(entry.id);
      for (const name of ["normal", "color"]) {
        const attribute = geometry.getAttribute(name) as BufferAttribute;
        expect(attribute.array, `${entry.id} ${name}`).toBeInstanceOf(Float32Array);
        expect(attribute.normalized, `${entry.id} ${name}`).toBe(false);
        expect(attribute.itemSize).toBe(3);
      }
      const normal = geometry.getAttribute("normal");
      for (let i = 0; i < normal.count; i += 97) {
        const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
        expect(length, entry.id).toBeGreaterThan(0.97);
        expect(length, entry.id).toBeLessThan(1.03);
      }
      const color = geometry.getAttribute("color");
      for (let i = 0; i < color.count; i += 97) {
        expect(color.getX(i)).toBeGreaterThanOrEqual(0);
        expect(color.getX(i)).toBeLessThanOrEqual(1);
      }
      // It merges with a geometry of plain float attributes (the material meshes).
      const plain = paint(
        prepare(
          new BufferGeometry().setAttribute(
            "position",
            new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
          ),
        ),
        "#ffffff",
      );
      expect(() => mergeOrThrow([geometry, plain], entry.id)).not.toThrow();
    }
  });

  it("hands out geometry that follows the rule of `prepare` (merges into the material meshes)", () => {
    for (const entry of MODEL_MANIFEST) {
      const geometry = models.geometryOf(entry.id);
      expect(geometry.index, entry.id).toBeNull();
      expect(Object.keys(geometry.attributes).sort(), entry.id).toEqual(
        [...PART_ATTRIBUTES].sort(),
      );
      const position = geometry.getAttribute("position");
      expect(position.count % 3, entry.id).toBe(0);
      expect(position.count, entry.id).toBeLessThanOrEqual(entry.maxTriangles * 3);
      expect(geometry.getAttribute("color").itemSize).toBe(3);
      expect(geometry.getAttribute("normal").count).toBe(position.count);
      const uv = geometry.getAttribute("uv");
      expect(uv.itemSize).toBe(2);
      // Vertex-colour models carry zero UVs; atlas models carry their real ones (below).
      if (!entry.atlas) expect(uv.array.every((value) => value === 0)).toBe(true);
    }
  });

  it("merges with the parts the builders make", () => {
    const quad = new BufferGeometry();
    quad.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    const built = paint(prepare(quad), "#ff0000");
    const model = models.geometryOf("bench");
    const count = model.getAttribute("position").count + 3;
    const merged = mergeOrThrow([built, model], "test");
    expect(merged.getAttribute("position").count).toBe(count);
    expect(merged.getAttribute("color").count).toBe(count);
    merged.dispose();
  });

  it("gives a fresh geometry on every call, so merging one never harms the next", () => {
    const first = models.geometryOf("barrel");
    const second = models.geometryOf("barrel");
    expect(first).not.toBe(second);
    first.translate(5, 5, 5);
    first.dispose();
    const position = second.getAttribute("position");
    expect(Math.min(...position.array.filter((_, i) => i % 3 === 1))).toBeGreaterThanOrEqual(0);
  });

  it("stands the models on the ground and reports their bounds", () => {
    const box = models.boundsOf("barrel");
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(box.max.y).toBeGreaterThan(0.5);
    expect(models.boundsOf("crate").max.y).toBeCloseTo(0.58, 1);
  });

  it("names the parts (the body first) and the material they belong on", () => {
    expect(models.partsOf("bench")[0]).toBe("body");
    expect(models.materialOf("bench")).toBe("flat");
  });

  it("throws for an unknown model or part", () => {
    expect(() => models.geometryOf("no-such-model")).toThrow(/not loaded/);
    expect(() => models.geometryOf("bench", "no-such-part")).toThrow(/no part/);
  });

  it("stores colours as linear numbers within a sane range", () => {
    const color = models.geometryOf("bench").getAttribute("color") as BufferAttribute;
    expect(color.array.every((value) => value >= 0 && value <= 4)).toBe(true);
  });
});

/** The atlas group of every atlas model, and one group the material tests look at. */
const GROUP_OF = Object.fromEntries(
  MODEL_MANIFEST.filter((entry) => entry.atlas).map((entry) => [entry.id, entry.atlas?.group]),
);
const ROOM_GROUP = "room-about";
const ATLAS_IDS = MODEL_MANIFEST.filter((entry) => entry.atlas).map((entry) => entry.id);

describe("ModelSet atlas models (docs/adr/0022)", () => {
  it("hands out geometry with the real UVs and a white colour, following the rule of `prepare`", () => {
    expect(ATLAS_IDS.length).toBeGreaterThan(0);
    for (const id of ATLAS_IDS) {
      const geometry = models.geometryOf(id);
      expect(geometry.index, id).toBeNull();
      expect(Object.keys(geometry.attributes).sort(), id).toEqual([...PART_ATTRIBUTES].sort());
      const uv = geometry.getAttribute("uv") as BufferAttribute;
      expect(
        uv.array.some((value) => value > 0),
        id,
      ).toBe(true);
      expect(
        uv.array.every((value) => value >= 0 && value <= 1),
        id,
      ).toBe(true);
      const color = geometry.getAttribute("color") as BufferAttribute;
      expect(
        color.array.every((value) => value === 1),
        id,
      ).toBe(true);
      expect(models.atlasGroupOf(id), id).toBe(GROUP_OF[id]);
      expect(() => models.materialOf(id), id).toThrow(/atlasMaterial/);
    }
  });

  it("has one atlas material per group (colour, normal map, orm as roughness and metalness)", () => {
    const material = models.atlasMaterial(ROOM_GROUP);
    expect(material).toBeInstanceOf(MeshStandardMaterial);
    expect(models.atlasMaterial(ROOM_GROUP)).toBe(material);
    expect(material?.map).toBeDefined();
    expect(material?.normalMap).not.toBeNull();
    // glTF normal maps, not flipped and without tangents: three's loader scales green by -1 here.
    expect(material?.normalScale.toArray()).toEqual([1, -1]);
    expect(material?.roughnessMap).not.toBeNull();
    expect(material?.roughnessMap).toBe(material?.metalnessMap);
    expect(models.atlasMaterial("no-such-group")).toBeUndefined();
    expect(models.atlasGroupOf("bench")).toBeUndefined();
  });

  it("merges the furniture into one mesh with the atlas material (one draw call)", () => {
    const material = models.atlasMaterial(ROOM_GROUP);
    expect(material).toBeDefined();
    const batch = new MeshBatch();
    let triangles = 0;
    for (const id of ATLAS_IDS) {
      const geometry = models.geometryOf(id);
      triangles += geometry.getAttribute("position").count / 3;
      batch.add(geometry);
    }
    const mesh: Mesh = batch.toMesh("furniture", material as MeshStandardMaterial);
    expect(mesh.material).toBe(material);
    expect(mesh.geometry.getAttribute("position").count / 3).toBe(triangles);
    expect(Object.keys(mesh.geometry.attributes).sort()).toEqual([...PART_ATTRIBUTES].sort());
    mesh.geometry.dispose();
  });

  it("loads the lighter geometry and no normal map on the low tier", async () => {
    const low = await loadModelSetFromDisk(ATLAS_IDS, "low");
    // A model that is already small has no lighter variant (it is the same file); the rest do.
    let lighter = 0;
    for (const id of ATLAS_IDS) {
      const lowCount = low.geometryOf(id).getAttribute("position").count;
      const fullCount = models.geometryOf(id).getAttribute("position").count;
      expect(lowCount, id).toBeLessThanOrEqual(fullCount);
      if (lowCount < fullCount) lighter += 1;
    }
    expect(lighter).toBeGreaterThan(ATLAS_IDS.length / 2);
    expect(low.atlasMaterial(ROOM_GROUP)?.normalMap ?? null).toBeNull();
    // Nothing to flip without a normal map: the scale stays at the default.
    expect(low.atlasMaterial(ROOM_GROUP)?.normalScale.toArray()).toEqual([1, 1]);
    low.dispose();
  });
});

describe("loadModels", () => {
  it("leaves atlas models out, with no atlas material, when their pictures cannot load", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const set = await loadModels(ATLAS_IDS);
    for (const id of ATLAS_IDS) expect(set.has(id), id).toBe(false);
    expect(set.atlasMaterial(ROOM_GROUP)).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("sofa-02");
  });

  it("leaves a model that cannot be loaded out of the set and warns once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const progress: number[] = [];
    // Relative URLs cannot be fetched in Node: every file fails, as when the server is down.
    const set = await loadModels(["bench", "barrel", "no-such-model"], (fraction) =>
      progress.push(fraction),
    );
    expect(set.has("bench")).toBe(false);
    expect(set.has("barrel")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("barrel, bench, no-such-model");
    expect(progress.at(-1)).toBe(1);
  });

  it("is done at once when there is nothing to load", async () => {
    const progress: number[] = [];
    const set = await loadModels([], (fraction) => progress.push(fraction));
    expect(set.has("bench")).toBe(false);
    expect(progress).toEqual([1]);
  });
});
