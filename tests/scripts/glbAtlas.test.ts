import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { readAtlasGlb, writeAtlasGlb } from "../../scripts/lib/atlasBake.mjs";
import { composeAtlas, coverPicture, recolorPicture } from "../../scripts/lib/atlasPack.mjs";
import { assertCoversUsed } from "../../scripts/lib/atlasRun.mjs";
import {
  bakeGlbAtlasModel,
  compactTiled,
  placeTileUvs,
  type BakeGlbAtlasOptions,
  type TiledPart,
} from "../../scripts/lib/glbAtlas.mjs";
import { simplifyTiled, tileShares, weldTiled } from "../../scripts/lib/glbSimplify.mjs";
import {
  bakeGlb,
  linearToSrgbByte,
  readGlb,
  srgbToLinear,
  type RawImage,
} from "../../scripts/lib/modelBake.mjs";
import { glbFrom } from "./glbFixture";

const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_BYTE = 5121;
const BYTE = 5120;
const BYTE_MAX = 255;

const TRIANGLE = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
const FACING_Z = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
const INDICES = new Uint16Array([0, 1, 2, 0]);

/**
 * One node per material, each a triangle in the x-y plane (the second one 3 m along x): "sign" has the
 * picture, "paint" is plain red. The picture's UVs are `uvs`.
 */
function signGlb(uvs: readonly number[], sign: Record<string, unknown> = {}): Buffer {
  return glbFrom(
    {
      scenes: [{ nodes: [0, 1] }],
      nodes: [
        { name: "sign", mesh: 0 },
        { name: "post", mesh: 1, translation: [3, 0, 0] },
      ],
      meshes: [
        {
          primitives: [
            { attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 },
          ],
        },
        { primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 3, material: 1 }] },
      ],
      materials: [
        { name: "sign", pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, ...sign },
        { name: "paint", pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } },
      ],
      textures: [{ source: 0 }],
      images: [{ bufferView: 4, mimeType: "image/png" }],
      accessors: [
        { bufferView: 0, componentType: FLOAT, count: 3, type: "VEC3" },
        { bufferView: 1, componentType: FLOAT, count: 3, type: "VEC3" },
        { bufferView: 2, componentType: FLOAT, count: 3, type: "VEC2" },
        { bufferView: 3, componentType: UNSIGNED_SHORT, count: 3, type: "SCALAR" },
      ],
    },
    [TRIANGLE, FACING_Z, new Float32Array(uvs), INDICES, new Uint8Array(4)],
  );
}

function bake(glb: Uint8Array, overrides: Partial<BakeGlbAtlasOptions> = {}) {
  return bakeGlbAtlasModel({
    name: "stall",
    source: "stall.glb",
    glb,
    scale: 1,
    yawDeg: 0,
    centerXZ: false,
    groundY: false,
    offset: [0, 0, 0],
    ...overrides,
  });
}

/** The UVs of the vertices of a tile. */
function uvsOf(part: TiledPart, tile: number): number[][] {
  return part.tileIndex.flatMap((of, i) =>
    of === tile ? [[part.uvs[i * 2] ?? NaN, part.uvs[i * 2 + 1] ?? NaN]] : [],
  );
}

describe("bakeGlbAtlasModel", () => {
  const inside = [0, 0, 1, 0, 0, 1];

  it("gives a picture and a plain colour a tile each", () => {
    const { part, tiles, clampedTriangles } = bake(signGlb(inside));
    expect(tiles).toEqual([
      { key: "stall.glb#0", image: 0, color: null, material: "sign" },
      { key: "rgb(255,0,0)", image: null, color: [BYTE_MAX, 0, 0], material: "paint" },
    ]);
    expect(part.indices).toHaveLength(6);
    expect(uvsOf(part, 0)).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
    ]);
    // A swatch is read in its middle, so no filter tap leaves it.
    expect(uvsOf(part, 1)).toEqual(Array(3).fill([0.5, 0.5]));
    expect(clampedTriangles).toBe(0);
  });

  it("gives a row that recolours a picture a tile of its own", () => {
    const { tiles } = bake(signGlb(inside), { ownPictures: { sign: "stall-navy" } });
    expect(tiles.map(({ key }) => key)).toEqual(["stall.glb#0:stall-navy", "rgb(255,0,0)"]);
  });

  it("reads the picture of the old spec-gloss materials", () => {
    const { tiles } = bake(
      signGlb(inside, {
        pbrMetallicRoughness: {},
        extensions: { KHR_materials_pbrSpecularGlossiness: { diffuseTexture: { index: 0 } } },
      }),
    );
    expect(tiles[0]?.image).toBe(0);
  });

  it("moves a repeated picture back into its tile and counts the triangles it had to clamp", () => {
    const repeated = bake(signGlb([4, -2, 5, -2, 4, -1]));
    expect(uvsOf(repeated.part, 0)).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
    ]);
    expect(repeated.clampedTriangles).toBe(0);
    const wide = bake(signGlb([0, 0, 3, 0, 0, 1]));
    expect(wide.clampedTriangles).toBe(1);
    expect(uvsOf(wide.part, 0).every(([u = -1]) => u >= 0 && u <= 1)).toBe(true);
  });

  it("paints a material over, keeps only some nodes, drops others and rejects a wrong name", () => {
    expect(bake(signGlb(inside), { recolor: { sign: "#102030" } }).tiles[0]?.color).toEqual([
      0x10, 0x20, 0x30,
    ]);
    expect(bake(signGlb(inside), { keepNodes: ["post"] }).tiles).toHaveLength(1);
    expect(bake(signGlb(inside), { drop: { materials: ["paint"] } }).tiles).toHaveLength(1);
    expect(() => bake(signGlb(inside), { recolor: { roof: "#102030" } })).toThrow(/"roof"/);
    expect(() => bake(signGlb(inside), { drop: { nodes: ["sign", "post"] } })).toThrow(
      /no triangles/,
    );
  });

  it("leaves the small parts out of the low version only, without moving it or its tiles", () => {
    const whole = bake(signGlb(inside), { centerXZ: true });
    expect(whole.lowPart).toEqual(whole.part);
    const { part, lowPart, tiles } = bake(signGlb(inside), {
      centerXZ: true,
      lowDrop: { materials: ["paint"] },
    });
    expect(part).toEqual(whole.part);
    expect(tiles).toEqual(whole.tiles);
    expect(lowPart.indices).toHaveLength(3);
    expect(lowPart.positions).toEqual(part.positions.slice(0, 9));
    expect(() => bake(signGlb(inside), { lowDrop: { materials: ["nope"] } })).toThrow(
      /leaves nothing out/,
    );
  });

  it("centres, grounds and scales like the other bake", () => {
    const { part } = bake(signGlb(inside), {
      scale: 2,
      centerXZ: true,
      groundY: true,
      offset: [0, 1, 0],
    });
    const xs = part.positions.filter((_, i) => i % 3 === 0);
    const ys = part.positions.filter((_, i) => i % 3 === 1);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([-4, 4]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([1, 3]);
  });
});

describe("a skinned mesh", () => {
  /** A triangle whose only joint stands turned a quarter about x and 2 m up: it is stored lying down. */
  const skinned = glbFrom(
    {
      scenes: [{ nodes: [0, 1] }],
      nodes: [
        { name: "bear", mesh: 0, skin: 0, translation: [9, 9, 9] },
        {
          name: "joint",
          translation: [0, 2, 0],
          rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
        },
      ],
      skins: [{ joints: [1], inverseBindMatrices: 5 }],
      meshes: [
        {
          primitives: [
            {
              attributes: { POSITION: 0, NORMAL: 1, JOINTS_0: 2, WEIGHTS_0: 3 },
              indices: 4,
              material: 0,
            },
          ],
        },
      ],
      materials: [{ name: "fur", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] } }],
      accessors: [
        { bufferView: 0, componentType: FLOAT, count: 3, type: "VEC3" },
        { bufferView: 1, componentType: FLOAT, count: 3, type: "VEC3" },
        { bufferView: 2, componentType: UNSIGNED_BYTE, count: 3, type: "VEC4" },
        { bufferView: 3, componentType: FLOAT, count: 3, type: "VEC4" },
        { bufferView: 4, componentType: UNSIGNED_SHORT, count: 3, type: "SCALAR" },
        { bufferView: 5, componentType: FLOAT, count: 1, type: "MAT4" },
      ],
    },
    [
      TRIANGLE,
      FACING_Z,
      new Uint8Array(12),
      new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
      INDICES,
      new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    ],
  );
  // The joint turns y to z and z to -y, then lifts by 2; the mesh node's own place does not count.
  const posed = [0, 2, 0, 1, 2, 0, 0, 2, 1];

  it("is baked in the pose it stands in, by both bakes", () => {
    const { part } = bake(skinned);
    part.positions.forEach((value, i) => expect(value).toBeCloseTo(posed[i] ?? NaN, 5));
    expect(part.normals[1]).toBeCloseTo(-1, 5);
    const image: RawImage = { width: 1, height: 1, channels: 4, data: new Uint8Array(4) };
    const [body] = bakeGlb({
      glb: skinned,
      scale: 1,
      yawDeg: 0,
      centerXZ: false,
      groundY: false,
      offset: [0, 0, 0],
      gain: 1,
      remap: [],
      recolor: {},
      parts: [],
      loadImage: () => image,
    });
    body?.positions.forEach((value, i) => expect(value).toBeCloseTo(posed[i] ?? NaN, 5));
  });
});

/** A grid of `cells` x `cells` quads split into two tiles down the middle, with a little bump. */
function gridPart(cells: number): TiledPart {
  const part: TiledPart = {
    name: "body",
    positions: [],
    normals: [],
    uvs: [],
    tileIndex: [],
    indices: [],
  };
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      const base = part.tileIndex.length;
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ] as const) {
        const [px, py] = [(x + dx) / cells, (y + dy) / cells];
        part.positions.push(px, py, Math.sin(px * 5) * Math.cos(py * 5) * 0.05);
        part.normals.push(0, 0, 1);
        part.uvs.push(px, py);
        part.tileIndex.push(x < cells / 2 ? 0 : 1);
      }
      part.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return part;
}

describe("simplifyTiled", () => {
  it("welds the corners neighbours share, but not across two tiles", () => {
    const welded = weldTiled(gridPart(4));
    // Five by five corners, and the middle column twice: once per tile.
    expect(welded.tileIndex).toHaveLength(30);
    expect(welded.indices).toHaveLength(4 * 4 * 6);
  });

  it("reaches its target and never makes a triangle of two tiles", async () => {
    const part = await simplifyTiled(gridPart(24), 200);
    expect(part.indices.length / 3).toBeLessThanOrEqual(200);
    expect(part.indices.length).toBeGreaterThan(0);
    for (let i = 0; i < part.indices.length; i += 3) {
      const tiles = [0, 1, 2].map((c) => part.tileIndex[part.indices[i + c] ?? -1]);
      expect(new Set(tiles).size).toBe(1);
    }
  });

  it("leaves a part that is small enough alone", async () => {
    const part = gridPart(2);
    expect(await simplifyTiled(part, 8)).toBe(part);
  });

  it("shares a target so small tiles keep all they have and big ones split the rest", () => {
    expect(tileShares([10, 1000, 500], 210)).toEqual([10, 100, 100]);
    expect(tileShares([5, 5], 100)).toEqual([5, 5]);
  });
});

describe("placing and writing", () => {
  it("moves the UVs into the rectangle of their tile", () => {
    const placed = placeTileUvs(
      { uvs: [0, 0, 1, 1, 0.5, 0.5], tileIndex: [0, 0, 1] },
      [
        { x: 8, y: 8, size: 48 },
        { x: 72, y: 8, size: 48 },
      ],
      128,
    );
    expect(placed).toEqual([8 / 128, 8 / 128, 56 / 128, 56 / 128, 96 / 128, 32 / 128]);
    expect(() => placeTileUvs({ uvs: [0, 0], tileIndex: [3] }, [], 128)).toThrow(/no tile/);
  });

  it("drops the vertices nothing uses", () => {
    const part = gridPart(2);
    expect(compactTiled({ ...part, indices: [0, 1, 2] }).tileIndex).toHaveLength(3);
  });

  it("writes byte normals and short UVs when asked, and reads them back", () => {
    const part = gridPart(3);
    const bytes = writeAtlasGlb(part, { quantize: true });
    const { json } = readGlb(bytes);
    const accessors = json.accessors as { componentType: number; normalized?: boolean }[];
    expect(json.extensionsRequired).toEqual(["KHR_mesh_quantization"]);
    expect(accessors.some((a) => a.componentType === BYTE && a.normalized)).toBe(true);
    expect(accessors.some((a) => a.componentType === UNSIGNED_SHORT && a.normalized)).toBe(true);
    const back = readAtlasGlb(bytes);
    expect(back.indices).toEqual(part.indices);
    back.uvs.forEach((value, i) => expect(value).toBeCloseTo(part.uvs[i] ?? NaN, 4));
    expect(bytes.length).toBeLessThan(writeAtlasGlb(part).length);
  });
});

describe("the pixels", () => {
  it("turns linear light back into the byte it came from", () => {
    for (const byte of [0, 5, 40, 128, 255]) {
      expect(linearToSrgbByte(srgbToLinear(byte / BYTE_MAX))).toBe(byte);
    }
    expect([linearToSrgbByte(-1), linearToSrgbByte(2)]).toEqual([0, BYTE_MAX]);
  });

  it("fills a tile without a picture with its own colour", async () => {
    const raw = await composeAtlas({
      tiles: [
        { placement: { id: "a", col: 0, row: 0, cells: 1 }, file: null, color: [10, 20, 30] },
        { placement: { id: "b", col: 1, row: 0, cells: 1 }, file: null },
      ],
      layout: { tile: 8, padding: 2 },
      referenceSize: 16,
      atlasSize: 16,
      fill: [1, 2, 3],
    });
    expect([...raw.subarray(0, 3)]).toEqual([10, 20, 30]);
    expect([...raw.subarray(8 * 3, 8 * 3 + 3)]).toEqual([1, 2, 3]);
  });

  it("swaps one colour of a picture and leaves the others", async () => {
    const row = [240, 48, 144, 20, 160, 40];
    const picture = await sharp(Buffer.from([...row, ...row]), {
      raw: { width: 2, height: 2, channels: 3 },
    })
      .png()
      .toBuffer();
    const swapped = await recolorPicture(picture, 2, [
      { from: "#f03090", to: "#1f9e8f", tolerance: 0.1 },
    ]);
    const { data } = await sharp(swapped).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 6)]).toEqual([0x1f, 0x9e, 0x8f, 20, 160, 40]);
  });
});

describe("assertCoversUsed", () => {
  const tiles = [
    { image: 0, material: "sign" },
    { image: null, material: "paint" },
  ];

  it("takes a cover of a picture of the row", () => {
    expect(() => assertCoversUsed([{ material: "sign" }], tiles)).not.toThrow();
  });

  it("refuses a cover whose material is missing or has no picture", () => {
    for (const material of ["sing", "paint"]) {
      expect(() => assertCoversUsed([{ material }], tiles)).toThrow(material);
    }
  });
});

describe("coverPicture", () => {
  const RED = [200, 0, 0];
  const BLUE = [0, 0, 200];
  /** A 4 x 4 picture of vertical stripes, red and blue, with a white patch top left. */
  async function striped(): Promise<Buffer> {
    const pixels: number[] = [];
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const white = x < 2 && y < 2;
        pixels.push(...(white ? [255, 255, 255] : x % 2 === 0 ? RED : BLUE));
      }
    }
    return sharp(Buffer.from(pixels), { raw: { width: 4, height: 4, channels: 3 } })
      .png()
      .toBuffer();
  }
  const pixel = async (bytes: Buffer, x: number, y: number) => {
    const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({
      resolveWithObject: true,
    });
    const at = (y * info.width + x) * info.channels;
    return [...data.subarray(at, at + 3)];
  };

  it("fills a rectangle, given relative to the picture, with a colour", async () => {
    const covered = await coverPicture(await striped(), [
      { rect: [0, 0, 0.5, 0.5], color: "#102030" },
    ]);
    expect(await pixel(covered, 1, 1)).toEqual([16, 32, 48]);
    expect(await pixel(covered, 2, 0)).toEqual(RED);
    expect(await pixel(covered, 0, 2)).toEqual(RED);
  });

  it("copies another place of the same picture, so that the stripes go on", async () => {
    const covered = await coverPicture(await striped(), [
      { rect: [0, 0, 0.5, 0.5], from: [0, 0.5] },
    ]);
    expect(await pixel(covered, 0, 0)).toEqual(RED);
    expect(await pixel(covered, 1, 1)).toEqual(BLUE);
  });

  it("refuses a source place that leaves the picture", async () => {
    await expect(
      coverPicture(await striped(), [{ rect: [0, 0, 0.5, 0.5], from: [0.75, 0] }]),
    ).rejects.toThrow(/leaves the picture/);
  });
});
