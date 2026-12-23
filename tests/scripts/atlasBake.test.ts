import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MODEL_ATLAS, atlasFiles } from "@/config/modelAtlas";
import { MODEL_MANIFEST, MODEL_PACKS } from "@/config/models";

import {
  UV_EPSILON,
  atlasTriangleCount,
  bakeAtlasModel,
  innerRect,
  placeTiles,
  readAtlasGlb,
  remapUvs,
  simplifyPart,
  writeAtlasGlb,
} from "../../scripts/lib/atlasBake.mjs";
import { composeAtlas, scaledLayout } from "../../scripts/lib/atlasPack.mjs";
import {
  atlasFileList,
  bakeAtlasGroups,
  resolveInside,
  type AtlasConfigJson,
  type AtlasEntry,
} from "../../scripts/lib/atlasRun.mjs";
import { readGlb } from "../../scripts/lib/modelBake.mjs";

const FLOAT = 5126;
const UNSIGNED_INT = 5125;
const ROOT = process.cwd();
const TARGET_TOLERANCE = 0.05;
const BUMP_HEIGHT = 0.1;
const BUMP_FREQUENCY = 6;

/** A glTF (JSON + bin) of an n x n grid of quads facing +z, UVs spanning 0..uvScale. */
function gridGltf(cells: number, uvScale = 1) {
  const side = cells + 1;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      // A little bump, so the simplifier cannot collapse everything at no cost.
      const bump =
        BUMP_HEIGHT *
        Math.sin((x / cells) * BUMP_FREQUENCY) *
        Math.cos((y / cells) * BUMP_FREQUENCY);
      positions.push(x / cells, y / cells, bump);
      normals.push(0, 0, 1);
      uvs.push((x / cells) * uvScale, (y / cells) * uvScale);
    }
  }
  const indices: number[] = [];
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      const a = y * side + x;
      indices.push(a, a + 1, a + side, a + 1, a + side + 1, a + side);
    }
  }
  const arrays = [
    new Float32Array(positions),
    new Float32Array(normals),
    new Float32Array(uvs),
    new Uint32Array(indices),
  ];
  const bin = Buffer.concat(arrays.map((array) => Buffer.from(array.buffer)));
  let offset = 0;
  const bufferViews = arrays.map((array) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: array.byteLength };
    offset += array.byteLength;
    return view;
  });
  const gltf = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "grid", mesh: 0 }],
    meshes: [
      {
        primitives: [
          { attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 },
        ],
      },
    ],
    materials: [
      {
        normalTexture: { index: 1 },
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicRoughnessTexture: { index: 2 },
        },
      },
    ],
    textures: [{ source: 0 }, { source: 1 }, { source: 2 }],
    images: [
      { uri: "textures/diff.jpg" },
      { uri: "textures/nor.jpg" },
      { uri: "textures/arm.jpg" },
    ],
    accessors: [
      { bufferView: 0, componentType: FLOAT, count: side * side, type: "VEC3" },
      { bufferView: 1, componentType: FLOAT, count: side * side, type: "VEC3" },
      { bufferView: 2, componentType: FLOAT, count: side * side, type: "VEC2" },
      { bufferView: 3, componentType: UNSIGNED_INT, count: indices.length, type: "SCALAR" },
    ],
    bufferViews,
    buffers: [{ byteLength: bin.length, uri: "grid.bin" }],
  };
  return { gltf, bin };
}

function bakeGrid(cells: number, uvScale = 1, name = "grid") {
  const { gltf, bin } = gridGltf(cells, uvScale);
  return bakeAtlasModel({
    name,
    gltf,
    bin,
    scale: 1,
    yawDeg: 0,
    centerXZ: true,
    groundY: true,
    offset: [0, 0, 0],
  });
}

describe("atlas layout and UV remap", () => {
  it("places tiles in manifest order on the first free cell, big ones aligned to their size", () => {
    const placements = placeTiles(
      [
        { id: "a", cells: 1 },
        { id: "big", cells: 2 },
        { id: "b", cells: 1 },
      ],
      4,
    );
    expect(placements).toEqual([
      { id: "a", col: 0, row: 0, cells: 1 },
      { id: "big", col: 2, row: 0, cells: 2 },
      { id: "b", col: 1, row: 0, cells: 1 },
    ]);
  });

  it("reports a full atlas and a tile that cannot fit, naming the model", () => {
    const four = ["a", "b", "c", "d", "e"].map((id) => ({ id, cells: 1 }));
    expect(() => placeTiles(four, 2)).toThrow(/Model "e": the atlas is full/);
    expect(() => placeTiles([{ id: "huge", cells: 3 }], 2)).toThrow(/Model "huge"/);
  });

  it("keeps the picture a padding inside the tile on every side", () => {
    const rect = innerRect({ id: "m", col: 1, row: 2, cells: 1 }, 512, 16);
    expect(rect).toEqual({ x: 512 + 16, y: 1024 + 16, size: 512 - 32 });
    const double = innerRect({ id: "m", col: 2, row: 0, cells: 2 }, 512, 16);
    expect(double).toEqual({ x: 1024 + 16, y: 16, size: 1024 - 32 });
  });

  it("moves UVs 0..1 into the tile's inner rectangle of the atlas (v from the top, like glTF)", () => {
    const rect = innerRect({ id: "m", col: 1, row: 0, cells: 1 }, 512, 16);
    const [u0, v0, u1, v1, uMid, vMid] = remapUvs([0, 0, 1, 1, 0.5, 0.5], rect, 2048);
    expect(u0).toBeCloseTo((512 + 16) / 2048, 10);
    expect(v0).toBeCloseTo(16 / 2048, 10);
    expect(u1).toBeCloseTo((1024 - 16) / 2048, 10);
    expect(v1).toBeCloseTo((512 - 16) / 2048, 10);
    expect(uMid).toBeCloseTo(768 / 2048, 10);
    expect(vMid).toBeCloseTo(256 / 2048, 10);
  });

  it("scales the layout to a smaller atlas and refuses sizes that break whole pixels", () => {
    expect(scaledLayout({ tile: 512, padding: 16 }, 2048, 1024)).toEqual({ tile: 256, padding: 8 });
    expect(() => scaledLayout({ tile: 512, padding: 16 }, 2048, 16)).toThrow(/whole pixels/);
  });
});

describe("composeAtlas: padding copies the picture's edges", () => {
  let dir = "";
  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "atlas-pack-"));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("copies the edge pixels into the padding and leaves the rest of the atlas empty", async () => {
    // A 2x2 picture (red, green / blue, white) resized to a 4px square inside an 8px tile.
    const file = path.join(dir, "quad.png");
    await sharp(Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]), {
      raw: { width: 2, height: 2, channels: 3 },
    })
      .png()
      .toFile(file);
    const fill = [10, 20, 30] as const;
    const raw = await composeAtlas({
      tiles: [{ placement: { id: "m", col: 1, row: 0, cells: 1 }, file }],
      layout: { tile: 8, padding: 2 },
      referenceSize: 16,
      atlasSize: 16,
      fill,
    });
    const at = (x: number, y: number) => [...raw.subarray((y * 16 + x) * 3, (y * 16 + x) * 3 + 3)];
    // The tile is x 8..15, y 0..7; its picture is x 10..13, y 2..5.
    expect(at(0, 0)).toEqual([...fill]);
    expect(at(8, 8)).toEqual([...fill]);
    // The four corners of the picture are the picture's four colours.
    expect(at(10, 2)).toEqual([255, 0, 0]);
    expect(at(13, 2)).toEqual([0, 255, 0]);
    expect(at(10, 5)).toEqual([0, 0, 255]);
    expect(at(13, 5)).toEqual([255, 255, 255]);
    // The padding repeats the nearest picture pixel.
    expect(at(8, 0)).toEqual(at(10, 2));
    expect(at(15, 0)).toEqual(at(13, 2));
    expect(at(8, 7)).toEqual(at(10, 5));
    expect(at(15, 7)).toEqual(at(13, 5));
    expect(at(9, 3)).toEqual(at(10, 3));
    expect(at(14, 4)).toEqual(at(13, 4));
    expect(at(11, 0)).toEqual(at(11, 2));
    expect(at(11, 7)).toEqual(at(11, 5));
  });

  it("fills a tile without a picture with the fill colour", async () => {
    const raw = await composeAtlas({
      tiles: [{ placement: { id: "m", col: 0, row: 0, cells: 1 }, file: null }],
      layout: { tile: 8, padding: 2 },
      referenceSize: 16,
      atlasSize: 16,
      fill: [128, 128, 255],
    });
    expect([...raw.subarray(0, 3)]).toEqual([128, 128, 255]);
    expect(raw.length).toBe(16 * 16 * 3);
  });
});

describe("bakeAtlasModel", () => {
  it("keeps the UVs and the three picture names, stands the model on the ground and centres it", () => {
    const { part, textures } = bakeGrid(4);
    expect(textures).toEqual({
      color: "textures/diff.jpg",
      normal: "textures/nor.jpg",
      orm: "textures/arm.jpg",
    });
    expect(part.uvs.length / 2).toBe(part.positions.length / 3);
    expect(Math.min(...part.uvs)).toBe(0);
    expect(Math.max(...part.uvs)).toBe(1);
    const ys = part.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(0, 6);
    const xs = part.positions.filter((_, i) => i % 3 === 0);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(0, 6);
  });

  it("rejects UVs outside 0..1 and names the model", () => {
    expect(() => bakeGrid(4, 2, "tiling-rug")).toThrow(/Model "tiling-rug".*outside 0\.\.1/);
    expect(() => bakeGrid(4, 1 + 10 * UV_EPSILON, "slightly-over")).toThrow(
      /Model "slightly-over"/,
    );
  });

  it("forgives rounding noise within the epsilon and clamps it into 0..1", () => {
    const { part } = bakeGrid(4, 1 + UV_EPSILON / 2);
    expect(Math.max(...part.uvs)).toBe(1);
  });

  it("refuses a model with more than one texture set", () => {
    const { gltf, bin } = gridGltf(2);
    const [material] = gltf.materials;
    const [mesh] = gltf.meshes;
    const [primitive] = mesh?.primitives ?? [];
    if (!material || !mesh || !primitive) throw new Error("fixture");
    gltf.materials.push({ ...material });
    mesh.primitives.push({ ...primitive, material: 1 });
    expect(() =>
      bakeAtlasModel({
        name: "two-sets",
        gltf,
        bin,
        scale: 1,
        yawDeg: 0,
        centerXZ: false,
        groundY: false,
        offset: [0, 0, 0],
      }),
    ).toThrow(/Model "two-sets": uses 2 materials/);
  });
});

describe("simplifyPart", () => {
  it.each([0.5, 0.25])("reaches %s of the triangles within 5%", async (share) => {
    const { part } = bakeGrid(60);
    const target = Math.round(atlasTriangleCount(part) * share);
    const simplified = await simplifyPart(part, target);
    const count = atlasTriangleCount(simplified);
    expect(count).toBeLessThanOrEqual(target);
    expect(count).toBeGreaterThanOrEqual(target * (1 - TARGET_TOLERANCE));
    // Every vertex of the result is used and keeps a UV inside 0..1.
    expect(simplified.positions.length / 3).toBe(simplified.uvs.length / 2);
    expect(Math.max(...simplified.indices)).toBeLessThan(simplified.positions.length / 3);
    expect(simplified.uvs.every((value) => value >= 0 && value <= 1)).toBe(true);
  });

  it("returns a part at or under the target unchanged", async () => {
    const { part } = bakeGrid(4);
    expect(await simplifyPart(part, atlasTriangleCount(part))).toBe(part);
  });
});

describe("writeAtlasGlb", () => {
  it("writes position, normal, uv and indices only, and reads back the same numbers", () => {
    const { part } = bakeGrid(3);
    const bytes = writeAtlasGlb(part);
    const { json } = readGlb(bytes);
    const primitive = (json as unknown as { meshes: { primitives: { attributes: object }[] }[] })
      .meshes[0]?.primitives[0];
    expect(Object.keys(primitive?.attributes ?? {})).toEqual(["POSITION", "NORMAL", "TEXCOORD_0"]);
    expect(json).not.toHaveProperty("materials");
    expect(json).not.toHaveProperty("images");
    expect(json).not.toHaveProperty("textures");
    const back = readAtlasGlb(bytes);
    expect(back.indices).toEqual(part.indices);
    expect(back.uvs).toEqual(part.uvs.map(Math.fround));
    expect(writeAtlasGlb(part).equals(bytes)).toBe(true);
  });
});

describe("resolveInside", () => {
  it("accepts files below the folder and rejects anything that leaves it", () => {
    const folder = path.resolve("model");
    expect(resolveInside(folder, "textures/a.jpg")).toBe(path.join(folder, "textures", "a.jpg"));
    for (const bad of [
      "../x.bin",
      "textures/../../x.bin",
      "/etc/passwd",
      "C:/x.bin",
      "file:///x",
    ]) {
      expect(() => resolveInside(folder, bad), bad).toThrow();
    }
  });
});

describe("the atlas config mirrors", () => {
  it("lists the same atlas files in the script as in src/config/modelAtlas.ts", () => {
    const config = MODEL_ATLAS as unknown as AtlasConfigJson;
    for (const [name, group] of Object.entries(config.groups)) {
      expect(atlasFileList(name, group)).toEqual(atlasFiles(name));
    }
  });
});

const BAKE_TIMEOUT_MS = 180_000;

describe("bakeAtlasGroups over the room models", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(ROOT, "src", "config", "models.manifest.json"), "utf8"),
  ) as {
    packs: Record<string, { localSources?: boolean }>;
    defaults: object;
    models: object[];
  };
  // The Sketchfab sources are not in git (docs/adr/0024), so only the tracked packs can be baked
  // again anywhere; `glbAtlas.test.ts` tests that route on a hand-made file.
  const entries = manifest.models
    .map((raw) => ({ ...manifest.defaults, ...raw }) as unknown as AtlasEntry)
    .filter((entry) => entry.atlas && !manifest.packs[entry.pack]?.localSources);
  const every = JSON.parse(
    readFileSync(path.join(ROOT, "src", "config", "modelAtlas.json"), "utf8"),
  ) as AtlasConfigJson;
  const config: AtlasConfigJson = {
    ...every,
    groups: Object.fromEntries(
      Object.entries(every.groups).filter(([name]) =>
        entries.some((entry) => entry.atlas.group === name),
      ),
    ),
  };
  const options = (outDir: string) => ({
    entries,
    config,
    sourceDir: path.join(ROOT, "assets", "models"),
    outDir,
  });
  const dirs: string[] = [];
  const temp = async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "atlas-bake-"));
    dirs.push(dir);
    return dir;
  };
  afterAll(async () => {
    for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  });

  it(
    "bakes the same bytes twice (deterministic), and they are the committed files",
    async () => {
      const [first, second] = [await temp(), await temp()];
      const a = await bakeAtlasGroups(options(first));
      const b = await bakeAtlasGroups(options(second));
      expect(a.failures).toEqual([]);
      expect(b.failures).toEqual([]);
      expect(a.written.size).toBe(b.written.size);
      expect(a.written.size).toBeGreaterThan(0);
      for (const file of a.written) {
        const relative = path.relative(first, file);
        const bytes = await readFile(file);
        expect(bytes.equals(await readFile(path.join(second, relative))), relative).toBe(true);
        // No stale output: `npm run models:bake` gives exactly the committed models (the WebP bytes
        // belong to the encoder build, so only the GLBs are compared).
        if (relative.endsWith(".glb")) {
          const committed = await readFile(path.join(ROOT, "public", "models", relative));
          expect(bytes.equals(committed), `${relative} is stale (run npm run models:bake)`).toBe(
            true,
          );
        }
      }
      expect(a.atlases.map((atlas) => atlas.file).sort()).toEqual(
        Object.keys(config.groups)
          .flatMap((name) => atlasFiles(name))
          .map(({ file }) => file)
          .sort(),
      );
    },
    BAKE_TIMEOUT_MS,
  );

  it(
    "writes a low variant at lowTriangles next to each model, with the UVs inside the tile",
    async () => {
      const out = await temp();
      const result = await bakeAtlasGroups(options(out));
      for (const [name, group] of Object.entries(config.groups)) {
        const members = entries.filter((entry) => entry.atlas.group === name);
        const reference = Math.max(group.sizes.low.color, group.sizes.medium.color);
        const placements = placeTiles(
          members.map((entry) => ({
            id: entry.id,
            cells: (entry.atlas.tile ?? group.tile) / group.tile,
          })),
          reference / group.tile,
        );
        for (const [index, entry] of members.entries()) {
          const full = readAtlasGlb(await readFile(path.join(out, entry.pack, `${entry.id}.glb`)));
          const low = readAtlasGlb(
            await readFile(path.join(out, entry.pack, `${entry.id}.low.glb`)),
          );
          expect(atlasTriangleCount(full), entry.id).toBeLessThanOrEqual(entry.maxTriangles);
          expect(atlasTriangleCount(low), entry.id).toBeLessThanOrEqual(entry.lowTriangles ?? 0);
          // A model that is already below its low cap has the same geometry in both files.
          expect(atlasTriangleCount(low), entry.id).toBeLessThanOrEqual(atlasTriangleCount(full));
          const placement = placements[index];
          if (!placement) throw new Error("no placement");
          const rect = innerRect(placement, group.tile, group.padding);
          for (const part of [full, low]) {
            const outside = part.uvs.filter((value, i) => {
              const inTile = value * reference - (i % 2 === 0 ? rect.x : rect.y);
              return !(inTile >= -1e-3 && inTile <= rect.size + 1e-3);
            });
            expect(outside, entry.id).toEqual([]);
          }
        }
      }
      expect(result.rows.map((row) => row.id)).toEqual(entries.map((entry) => entry.id));
    },
    BAKE_TIMEOUT_MS,
  );

  it("reports a model without a licence row, naming it, and writes nothing", async () => {
    const out = await temp();
    const aboutOnly = entries.filter((entry) => entry.atlas.group === "room-about");
    const result = await bakeAtlasGroups({
      ...options(out),
      entries: aboutOnly,
      check: (file) => {
        if (file.includes("sofa-02")) throw new Error("no row in public/models/LICENSES.md");
      },
    });
    expect(result.failures).toEqual(["sofa-02: no row in public/models/LICENSES.md"]);
    expect(result.written.size).toBe(0);
  });

  it("simplifies a model above its cap down to the cap (within 5%)", async () => {
    const out = await temp();
    const [first] = entries;
    if (!first) throw new Error("no entries");
    const cap = 1000;
    const result = await bakeAtlasGroups({
      ...options(out),
      entries: [{ ...first, maxTriangles: cap, lowTriangles: undefined }],
    });
    expect(result.failures).toEqual([]);
    const triangles = result.rows[0]?.triangles ?? 0;
    expect(triangles).toBeLessThanOrEqual(cap);
    expect(triangles).toBeGreaterThanOrEqual(cap * (1 - TARGET_TOLERANCE));
  });

  it("covers every atlas model whose source is in git", () => {
    expect(entries.map((entry) => entry.id)).toEqual(
      MODEL_MANIFEST.filter((entry) => entry.atlas && !MODEL_PACKS[entry.pack]?.localSources).map(
        (entry) => entry.id,
      ),
    );
  });
});

describe("a missing source", () => {
  it("is reported by model id", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "atlas-missing-"));
    try {
      await mkdir(path.join(dir, "src"), { recursive: true });
      await writeFile(path.join(dir, "keep"), "x");
      const config = JSON.parse(
        readFileSync(path.join(ROOT, "src", "config", "modelAtlas.json"), "utf8"),
      ) as AtlasConfigJson;
      const result = await bakeAtlasGroups({
        entries: [
          {
            id: "ghost",
            pack: "polyhaven",
            source: "ghost/ghost_1k.gltf",
            scale: 1,
            yawDeg: 0,
            centerXZ: true,
            groundY: true,
            offset: [0, 0, 0],
            maxTriangles: 100,
            atlas: { group: "room-about" },
          },
        ],
        config,
        sourceDir: path.join(dir, "src"),
        outDir: path.join(dir, "out"),
      });
      expect(result.failures[0]).toMatch(/^ghost: /);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
