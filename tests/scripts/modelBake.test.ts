import { describe, expect, it } from "vitest";

import {
  assertTriangleCap,
  bakeGlb,
  BODY_PART,
  hexToLinear,
  colorMatcher,
  partByColor,
  imageUrisOf,
  readAccessor,
  readBakedGlb,
  readGlb,
  applyRemaps,
  sampleTexture,
  srgbToLinear,
  triangleCount,
  withoutDegenerateTriangles,
  writeGlb,
  type BakeOptions,
  type RawImage,
} from "../../scripts/lib/modelBake.mjs";

const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const ALIGN = 4;

/** A 2x2 palette: red and green on the first row, blue and white on the second. */
const PALETTE: RawImage = {
  width: 2,
  height: 2,
  channels: 4,
  data: new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]),
};

/** A source GLB the way Kenney's kits are laid out: one textured mesh, a child part with a plain colour. */
function sourceGlb(): Uint8Array {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  // On a 2x2 image: (0.25, 0.25) is the red texel, (0.75, 0.25) green, (0.25, 0.75) blue.
  const uvs = new Float32Array([0.25, 0.25, 0.75, 0.25, 0.25, 0.75]);
  const indices = new Uint16Array([0, 1, 2, 0]); // the last one pads to 4 bytes
  const chunks = [positions, normals, uvs, indices].map((array) => Buffer.from(array.buffer));
  const offsets: number[] = [];
  let at = 0;
  for (const chunk of chunks) {
    offsets.push(at);
    at += chunk.length;
  }
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: "root", translation: [0, 2, 0], children: [1, 2] },
      { name: "box", mesh: 0, scale: [2, 2, 2], translation: [1, 0, 0] },
      { name: "drawer", mesh: 1, translation: [0, 0, 3] },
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
      {
        name: "colormap",
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, baseColorFactor: [1, 1, 1, 1] },
      },
      { name: "paint", pbrMetallicRoughness: { baseColorFactor: [0.1, 0.5, 0.2, 1] } },
    ],
    textures: [{ source: 0 }],
    images: [{ uri: "Textures/colormap.png" }],
    accessors: [
      { bufferView: 0, componentType: FLOAT, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: FLOAT, count: 3, type: "VEC3" },
      { bufferView: 2, componentType: FLOAT, count: 3, type: "VEC2" },
      { bufferView: 3, componentType: UNSIGNED_SHORT, count: 3, type: "SCALAR" },
    ],
    bufferViews: chunks.map((chunk, index) => ({
      buffer: 0,
      byteOffset: offsets[index],
      byteLength: chunk.length,
    })),
    buffers: [{ byteLength: at }],
  };
  const jsonBytes = Buffer.from(JSON.stringify(json));
  const jsonChunk = Buffer.concat([
    jsonBytes,
    Buffer.alloc((ALIGN - (jsonBytes.length % ALIGN)) % ALIGN, 0x20),
  ]);
  const bin = Buffer.concat(chunks);
  const out = Buffer.alloc(12 + 8 + jsonChunk.length + 8 + bin.length);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonChunk.length, 12);
  out.writeUInt32LE(CHUNK_JSON, 16);
  jsonChunk.copy(out, 20);
  const binAt = 20 + jsonChunk.length;
  out.writeUInt32LE(bin.length, binAt);
  out.writeUInt32LE(CHUNK_BIN, binAt + 4);
  bin.copy(out, binAt + 8);
  return out;
}

function options(overrides: Partial<BakeOptions> = {}): BakeOptions {
  return {
    glb: sourceGlb(),
    loadImage: () => PALETTE,
    scale: 1,
    yawDeg: 0,
    centerXZ: false,
    groundY: false,
    offset: [0, 0, 0],
    gain: 1,
    recolor: {},
    remap: [],
    parts: [],
    ...overrides,
  };
}

describe("readAccessor", () => {
  type Doc = ReturnType<typeof readGlb>;
  const accessors = (doc: Doc) => doc.json.accessors as { count: number; bufferView?: number }[];

  it("reads an accessor that fits its buffer", () => {
    const doc = readGlb(sourceGlb());
    const read = readAccessor(doc, 0);
    expect(read.count).toBe(3);
    expect(Array.from(read.array.slice(3, 6))).toEqual([1, 0, 0]);
  });

  it("refuses a count that reaches past the buffer, before it allocates", () => {
    const doc = readGlb(sourceGlb());
    const first = accessors(doc)[0];
    if (!first) throw new Error("the source has accessors");
    first.count = 2_000_000_000;
    expect(() => readAccessor(doc, 0)).toThrow(/buffer/);
  });

  it("refuses a negative or fractional count and an unbacked accessor with a huge one", () => {
    const doc = readGlb(sourceGlb());
    const first = accessors(doc)[0];
    if (!first) throw new Error("the source has accessors");
    first.count = -1;
    expect(() => readAccessor(doc, 0)).toThrow(/invalid count/);
    first.count = 1.5;
    expect(() => readAccessor(doc, 0)).toThrow(/invalid count/);
    delete first.bufferView;
    first.count = 2_000_000_000;
    expect(() => readAccessor(doc, 0)).toThrow(/without any data/);
  });
});

describe("srgbToLinear", () => {
  it("keeps black and white and darkens the middle", () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
    // The straight piece near black.
    expect(srgbToLinear(0.02)).toBeCloseTo(0.02 / 12.92, 6);
  });

  it("reads a #rrggbb colour as sRGB", () => {
    const [r, g, b] = hexToLinear("#ff8000");
    expect(r).toBeCloseTo(1);
    expect(g).toBeCloseTo(srgbToLinear(128 / 255), 6);
    expect(b).toBe(0);
    expect(() => hexToLinear("orange")).toThrow();
  });
});

describe("sampleTexture", () => {
  it("picks the nearest texel, v = 0 is the first row, and the result is linear", () => {
    expect(sampleTexture(PALETTE, 0.25, 0.25)).toEqual([1, 0, 0]);
    expect(sampleTexture(PALETTE, 0.75, 0.25)).toEqual([0, 1, 0]);
    expect(sampleTexture(PALETTE, 0.25, 0.75)).toEqual([0, 0, 1]);
    const grey: RawImage = {
      width: 1,
      height: 1,
      channels: 3,
      data: new Uint8Array([128, 128, 128]),
    };
    expect(sampleTexture(grey, 0.5, 0.5)[0]).toBeCloseTo(srgbToLinear(128 / 255), 6);
  });

  it("repeats outside 0..1 and survives the edges", () => {
    expect(sampleTexture(PALETTE, 1.25, 0.25)).toEqual([1, 0, 0]);
    expect(sampleTexture(PALETTE, -0.25, 0.25)).toEqual([0, 1, 0]);
    expect(sampleTexture(PALETTE, 1, 1)).toEqual([1, 0, 0]);
  });
});

describe("applyRemaps", () => {
  it("swaps a palette colour and keeps nearby shades in proportion", () => {
    const remap = { from: "#4060c0", to: "#c06040", tolerance: 0.1 };
    const [r, , b] = applyRemaps(hexToLinear("#4060c0"), [remap]);
    const [wantR, , wantB] = hexToLinear("#c06040");
    expect(r).toBeCloseTo(wantR, 5);
    expect(b).toBeCloseTo(wantB, 5);
    // A slightly darker blue stays slightly darker after the swap.
    const darker = applyRemaps(hexToLinear("#3a58b4"), [remap]);
    expect(darker[0]).toBeLessThan(r);
  });

  it("leaves other colours alone", () => {
    const red: [number, number, number] = [1, 0, 0];
    expect(applyRemaps(red, [{ from: "#0000ff", to: "#ff0000", tolerance: 0.2 }])).toEqual(red);
    expect(applyRemaps(red, [])).toEqual(red);
  });

  it("is applied to the palette texel while baking", () => {
    // The red texel (linear 1, 0, 0) becomes a darker red.
    const [body] = bakeGlb(
      options({ remap: [{ from: "#ff0000", to: "#800000", tolerance: 0.1 }] }),
    );
    expect(body?.colors[0]).toBeCloseTo(srgbToLinear(128 / 255), 5);
    expect(body?.colors.slice(1, 3)).toEqual([0, 0]);
  });
});

describe("bakeGlb", () => {
  it("lists the external image files of a GLB", () => {
    expect(imageUrisOf(sourceGlb())).toEqual(["Textures/colormap.png"]);
    expect(readGlb(sourceGlb()).json).toHaveProperty("nodes");
  });

  it("applies the node transforms and colours each vertex from the palette", () => {
    const [body, ...rest] = bakeGlb(options());
    expect(rest).toEqual([]);
    expect(body?.name).toBe(BODY_PART);
    // Both meshes are in the body: 2 triangles.
    expect(triangleCount([body!])).toBe(2);
    // The box: scale 2, moved by (1, 2, 0) (root + node).
    expect(body?.positions.slice(0, 9)).toEqual([1, 2, 0, 3, 2, 0, 1, 4, 0]);
    // The second triangle sits at the drawer's offset (0, 2, 3).
    expect(body?.positions.slice(9, 12)).toEqual([0, 2, 3]);
    // Texel colours (linear), then the plain material factor.
    expect(body?.colors.slice(0, 9)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect(body?.colors.slice(9, 12)).toEqual([0.1, 0.5, 0.2]);
    // Unit normals (the box is scaled uniformly, so they still point along +z).
    for (let i = 0; i < (body?.normals.length ?? 0); i += 3) {
      const [x = 0, y = 0, z = 0] = body?.normals.slice(i, i + 3) ?? [];
      expect(Math.hypot(x, y, z)).toBeCloseTo(1);
      expect(z).toBeCloseTo(1);
    }
  });

  it("keeps a named node as its own part, with its own colours", () => {
    const parts = bakeGlb(options({ parts: [{ name: "drawer", nodes: ["drawer"] }] }));
    expect(parts.map((part) => part.name)).toEqual([BODY_PART, "drawer"]);
    expect(parts.map((part) => triangleCount([part]))).toEqual([1, 1]);
    expect(parts[1]?.positions.slice(0, 3)).toEqual([0, 2, 3]);
    expect(parts[1]?.colors.slice(0, 3)).toEqual([0.1, 0.5, 0.2]);
  });

  it("splits a part by material name", () => {
    const parts = bakeGlb(options({ parts: [{ name: "paint", materials: ["paint"] }] }));
    expect(parts.map((part) => part.name)).toEqual([BODY_PART, "paint"]);
    expect(parts[1]?.colors.slice(0, 3)).toEqual([0.1, 0.5, 0.2]);
  });

  it("splits a part by palette colour: each triangle goes where its first vertex samples", () => {
    // The box triangle samples the red texel (first vertex), the drawer triangle has no texture.
    const parts = bakeGlb(options({ parts: [{ name: "glass", colors: ["#ff0000"] }] }));
    expect(parts.map((part) => part.name)).toEqual([BODY_PART, "glass"]);
    expect(parts.map((part) => triangleCount([part]))).toEqual([1, 1]);
    // The glass part holds the box triangle (its own copies of the vertices) with the palette colours.
    expect(parts[1]?.positions.slice(0, 9)).toEqual([1, 2, 0, 3, 2, 0, 1, 4, 0]);
    expect(parts[1]?.colors.slice(0, 9)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    // The body keeps the drawer triangle.
    expect(parts[0]?.positions.slice(0, 3)).toEqual([0, 2, 3]);
  });

  it("matches a palette colour only within its tolerance", () => {
    expect(() => bakeGlb(options({ parts: [{ name: "x", colors: ["#ee0000"] }] }))).toThrow(
      /no triangles/,
    );
    const near = bakeGlb(
      options({ parts: [{ name: "x", colors: ["#ee0000"], colorTolerance: 0.2 }] }),
    );
    expect(near.map((part) => part.name)).toEqual([BODY_PART, "x"]);
    expect(partByColor([{ name: "p", colors: ["#00ff00"] }], [0, 1, 0])).toBe("p");
    expect(partByColor([{ name: "p", colors: ["#00ff00"] }], [1, 0, 0])).toBeUndefined();
    // The matcher converts each listed colour once; an untextured triangle is a white texel.
    const match = colorMatcher([{ name: "w", colors: ["#ffffff"] }]);
    expect(match([1, 1, 1])).toBe("w");
    expect(match([0, 0, 0])).toBeUndefined();
  });

  it("fails on a part or recolour that matches nothing", () => {
    expect(() => bakeGlb(options({ parts: [{ name: "x", nodes: ["nope"] }] }))).toThrow(
      /no triangles/,
    );
    expect(() => bakeGlb(options({ recolor: { nope: "#ffffff" } }))).toThrow(/no material/);
  });

  it("scales, turns, centres, grounds and offsets in that order", () => {
    const [body] = bakeGlb(
      options({
        scale: 2,
        yawDeg: 90,
        centerXZ: true,
        groundY: true,
        offset: [0, 0.5, 0],
        parts: [{ name: "drawer", nodes: ["drawer"] }],
      }),
    );
    // Lowest point is y = 0 (before the offset): the lowest vertex is now at 0.5.
    const ys = (body?.positions ?? []).filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(0.5);
  });

  it("turns about +y by the yaw (a quarter turn sends +x to -z) and turns the normals with it", () => {
    const [body] = bakeGlb(options({ yawDeg: 90, parts: [] }));
    // The first vertex of the box was at (1, 2, 0): a quarter turn about +y gives (0, 2, -1).
    expect(body?.positions[0]).toBeCloseTo(0);
    expect(body?.positions[2]).toBeCloseTo(-1);
    // The +z normal turns into +x.
    expect(body?.normals[0]).toBeCloseTo(1);
    expect(body?.normals[2]).toBeCloseTo(0);
  });

  it("multiplies the colours by the gain and tint, or replaces a material's colour", () => {
    const [tinted] = bakeGlb(options({ gain: 0.5, tint: "#ff0000" }));
    expect(tinted?.colors.slice(0, 3)).toEqual([0.5, 0, 0]);
    const [recoloured] = bakeGlb(options({ recolor: { paint: "#00ff00" } }));
    expect(recoloured?.colors.slice(9, 12)).toEqual([0, 1, 0]);
  });
});

describe("writeGlb / readBakedGlb", () => {
  const parts = bakeGlb(options({ parts: [{ name: "drawer", nodes: ["drawer"] }] }));

  it("round-trips positions, normals, colours and indices of every part", () => {
    const back = readBakedGlb(writeGlb(parts));
    expect(back.map((part) => part.name)).toEqual(parts.map((part) => part.name));
    back.forEach((part, index) => {
      const source = parts[index];
      expect(part.indices).toEqual(source?.indices);
      part.positions.forEach((value, i) => expect(value).toBeCloseTo(source?.positions[i] ?? 0));
      part.normals.forEach((value, i) => expect(value).toBeCloseTo(source?.normals[i] ?? 0));
      part.colors.forEach((value, i) => expect(value).toBeCloseTo(source?.colors[i] ?? 0));
    });
  });

  it("writes only position, normal, colour and indices: no uv, tangent, material or texture", () => {
    const { json } = readGlb(writeGlb(parts));
    const meshes = json.meshes as { primitives: { attributes: Record<string, number> }[] }[];
    for (const mesh of meshes) {
      expect(Object.keys(mesh.primitives[0]?.attributes ?? {}).sort()).toEqual([
        "COLOR_0",
        "NORMAL",
        "POSITION",
      ]);
    }
    for (const forbidden of ["materials", "textures", "images", "samplers"]) {
      expect(json).not.toHaveProperty(forbidden);
    }
  });

  it("gives the same bytes every time", () => {
    expect(writeGlb(parts).equals(writeGlb(parts))).toBe(true);
    const again = bakeGlb(options({ parts: [{ name: "drawer", nodes: ["drawer"] }] }));
    expect(writeGlb(again).equals(writeGlb(parts))).toBe(true);
  });
});

describe("withoutDegenerateTriangles", () => {
  it("drops triangles without area and keeps the others", () => {
    const part = {
      name: "body",
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 2, 2],
      normals: [],
      colors: [],
      // The first is a proper triangle; the second has two corners at one point; the third is a line.
      indices: [0, 1, 2, 0, 3, 3, 0, 1, 1],
    };
    expect(withoutDegenerateTriangles(part)).toEqual([0, 1, 2]);
  });

  it("is applied while baking (no baked part has a degenerate triangle)", () => {
    for (const part of bakeGlb(options())) {
      expect(withoutDegenerateTriangles(part)).toEqual(part.indices);
    }
  });
});

describe("assertTriangleCap", () => {
  const parts = bakeGlb(options());

  it("passes at the cap and fails above it", () => {
    expect(() => assertTriangleCap(parts, 2)).not.toThrow();
    expect(() => assertTriangleCap(parts, 1)).toThrow(/exceed the cap of 1/);
  });
});
