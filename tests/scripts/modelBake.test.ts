import { describe, expect, it } from "vitest";

import {
  assertTriangleCap,
  bakeGlb,
  BODY_PART,
  collectPrimitives,
  hexToLinear,
  colorMatcher,
  GLASS_PART,
  glbCredits,
  imageSourcesOf,
  partByColor,
  imageUrisOf,
  quantizeVec3,
  readAccessor,
  readBakedGlb,
  readGlb,
  applyRemaps,
  sampleTexture,
  splitAuthor,
  srgbToLinear,
  textureTransformOf,
  triangleCount,
  withoutDegenerateTriangles,
  WRAP_CLAMP,
  writeGlb,
  type BakedPart,
  type BakeOptions,
  type BakeStats,
  type RawImage,
} from "../../scripts/lib/modelBake.mjs";
import { simplifyBakedParts, triangleShares, weldPart } from "../../scripts/lib/modelSimplify.mjs";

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

/* -------- stage 16A: the Sketchfab path (docs/adr/0023) -------- */

/** One chunk of the binary buffer: its bytes and, for a vertex attribute, its byte stride. */
type Chunk = ArrayBufferView;

/**
 * A GLB from a glTF JSON document whose buffer views are the `chunks` in order (view i = chunk i,
 * each 4-byte aligned), the way an exporter writes one.
 */
function glbFrom(json: Record<string, unknown>, chunks: readonly Chunk[]): Buffer {
  const parts: Buffer[] = [];
  const bufferViews: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  let at = 0;
  for (const chunk of chunks) {
    const bytes = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.length });
    const padding = (ALIGN - (bytes.length % ALIGN)) % ALIGN;
    parts.push(bytes, Buffer.alloc(padding));
    at += bytes.length + padding;
  }
  const full = {
    asset: { version: "2.0" },
    scene: 0,
    ...json,
    bufferViews,
    buffers: [{ byteLength: at }],
  };
  const jsonBytes = Buffer.from(JSON.stringify(full));
  const jsonChunk = Buffer.concat([
    jsonBytes,
    Buffer.alloc((ALIGN - (jsonBytes.length % ALIGN)) % ALIGN, 0x20),
  ]);
  const bin = Buffer.concat(parts);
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

const UP = [0, 0, 1];
/** Two separate triangles: one near x = 0, one near x = 10 (both facing +z). */
const TWO_TRIANGLES = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 10, 0, 0, 11, 0, 0, 10, 1, 0]);
const TWO_NORMALS = new Float32Array(Array.from({ length: 6 }, () => UP).flat());

/**
 * Two nodes ("left" with the triangle near x = 0, "right" with the one near x = 10), each its own
 * mesh and material, plus optional extra primitives on the left mesh.
 */
function twoNodeGlb(
  options: {
    materials?: Record<string, unknown>[];
    extraPrimitives?: Record<string, unknown>[];
    uvs?: Float32Array;
    images?: Record<string, unknown>[];
    textures?: Record<string, unknown>[];
    imageBytes?: Uint8Array;
    samplers?: Record<string, unknown>[];
    extensionsUsed?: string[];
  } = {},
): Buffer {
  const left = new Uint16Array([0, 1, 2, 0]);
  const right = new Uint16Array([3, 4, 5, 0]);
  const chunks: Chunk[] = [TWO_TRIANGLES, TWO_NORMALS, left, right];
  const accessors: Record<string, unknown>[] = [
    { bufferView: 0, componentType: FLOAT, count: 6, type: "VEC3" },
    { bufferView: 1, componentType: FLOAT, count: 6, type: "VEC3" },
    { bufferView: 2, componentType: UNSIGNED_SHORT, count: 3, type: "SCALAR" },
    { bufferView: 3, componentType: UNSIGNED_SHORT, count: 3, type: "SCALAR" },
  ];
  const attributes: Record<string, number> = { POSITION: 0, NORMAL: 1 };
  if (options.uvs) {
    chunks.push(options.uvs);
    accessors.push({ bufferView: chunks.length - 1, componentType: FLOAT, count: 6, type: "VEC2" });
    attributes.TEXCOORD_0 = accessors.length - 1;
  }
  let images = options.images;
  if (options.imageBytes) {
    chunks.push(options.imageBytes);
    images = [{ bufferView: chunks.length - 1, mimeType: "image/png" }];
  }
  return glbFrom(
    {
      ...(options.extensionsUsed ? { extensionsUsed: options.extensionsUsed } : {}),
      scenes: [{ nodes: [0] }],
      nodes: [
        { name: "root", children: [1, 2] },
        { name: "left", mesh: 0 },
        { name: "right", mesh: 1 },
      ],
      meshes: [
        {
          primitives: [{ attributes, indices: 2, material: 0 }, ...(options.extraPrimitives ?? [])],
        },
        { primitives: [{ attributes, indices: 3, material: 1 }] },
      ],
      materials: options.materials ?? [
        { name: "frame", pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } },
        { name: "pad", pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1] } },
      ],
      accessors,
      ...(images ? { images } : {}),
      ...(options.textures ? { textures: options.textures } : {}),
      ...(options.samplers ? { samplers: options.samplers } : {}),
    },
    chunks,
  );
}

function sketchfabOptions(glb: Uint8Array, overrides: Partial<BakeOptions> = {}): BakeOptions {
  return { ...options({ glb, centerXZ: false, groundY: false }), ...overrides };
}

describe("embedded pictures", () => {
  it("lists a buffer-view image with its bytes and leaves it out of the external files", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const glb = twoNodeGlb({ imageBytes: png });
    const [source] = imageSourcesOf(glb);
    expect(source?.index).toBe(0);
    expect(source?.uri).toBeUndefined();
    expect(Array.from(source?.bytes ?? [])).toEqual(Array.from(png));
    expect(imageUrisOf(glb)).toEqual([]);
    // The Kenney layout still lists its external file.
    expect(imageSourcesOf(sourceGlb())).toEqual([{ index: 0, uri: "Textures/colormap.png" }]);
  });

  it("samples an embedded picture through the image index the loader is given", () => {
    const glb = twoNodeGlb({
      imageBytes: new Uint8Array([1, 2, 3, 4]),
      textures: [{ source: 0 }],
      uvs: new Float32Array([0.75, 0.25, 0.75, 0.25, 0.75, 0.25, 0, 0, 0, 0, 0, 0]),
      materials: [
        { name: "frame", pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
        { name: "pad", pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1] } },
      ],
    });
    const asked: (string | null)[] = [];
    const [body] = bakeGlb(
      sketchfabOptions(glb, {
        loadImage: (uri, index) => {
          asked.push(uri);
          expect(index).toBe(0);
          return PALETTE;
        },
      }),
    );
    expect(asked).toEqual([null]);
    // (0.75, 0.25) is the green texel.
    expect(body?.colors.slice(0, 3)).toEqual([0, 1, 0]);
  });
});

describe("texture coordinates", () => {
  it("applies KHR_texture_transform: offset and scale, then rotation", () => {
    const shift = textureTransformOf({
      extensions: { KHR_texture_transform: { offset: [0.5, 0], scale: [2, 2] } },
    });
    expect(shift?.(0.25, 0.25)).toEqual([1, 0.5]);
    const turn = textureTransformOf({
      extensions: { KHR_texture_transform: { rotation: Math.PI / 2 } },
    });
    const [u = 0, v = 0] = turn?.(1, 0) ?? [];
    expect(u).toBeCloseTo(0);
    expect(v).toBeCloseTo(1);
    expect(textureTransformOf({ index: 0 })).toBeNull();
  });

  it("samples through the transform while baking", () => {
    // The red texel sits at (0.25, 0.25); the offset moves it to the green one at (0.75, 0.25).
    const glb = twoNodeGlb({
      images: [{ uri: "colormap.png" }],
      textures: [{ source: 0 }],
      extensionsUsed: ["KHR_texture_transform"],
      uvs: new Float32Array([0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0, 0, 0, 0, 0, 0]),
      materials: [
        {
          name: "frame",
          pbrMetallicRoughness: {
            baseColorTexture: {
              index: 0,
              extensions: { KHR_texture_transform: { offset: [0.5, 0] } },
            },
          },
        },
        { name: "pad", pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1] } },
      ],
    });
    const [body] = bakeGlb(sketchfabOptions(glb));
    expect(body?.colors.slice(0, 3)).toEqual([0, 1, 0]);
  });

  it("repeats far outside 0..1 and follows a clamping sampler", () => {
    expect(sampleTexture(PALETTE, 7.25, -3.75)).toEqual([1, 0, 0]);
    expect(sampleTexture(PALETTE, 1.75, 0.25, WRAP_CLAMP, WRAP_CLAMP)).toEqual([0, 1, 0]);
    expect(sampleTexture(PALETTE, -1.75, 0.25, WRAP_CLAMP, WRAP_CLAMP)).toEqual([1, 0, 0]);
  });
});

describe("primitives that are not triangles", () => {
  const lines = { attributes: { POSITION: 0 }, mode: 1, material: 0 };

  it("are skipped and counted by the vertex-colour bake", () => {
    const stats: BakeStats = {};
    const parts = bakeGlb(sketchfabOptions(twoNodeGlb({ extraPrimitives: [lines] }), { stats }));
    expect(triangleCount(parts)).toBe(2);
    expect(stats.skippedPrimitives).toBe(1);
    expect(stats.sourceTriangles).toBe(2);
  });

  it("still fail where the caller does not ask to skip them (the atlas path)", () => {
    const doc = readGlb(twoNodeGlb({ extraPrimitives: [lines] }));
    expect(() => collectPrimitives(doc, [])).toThrow(/only triangle primitives/);
  });
});

describe("box parts, drop and keepNodes", () => {
  const nearRight = { min: [9, -1, -1], max: [12, 2, 1] } as const;

  it("puts the triangles whose centroid lies in a box into that part", () => {
    const parts = bakeGlb(
      sketchfabOptions(twoNodeGlb(), { parts: [{ name: "arm", box: nearRight }] }),
    );
    expect(parts.map((part) => [part.name, triangleCount([part])])).toEqual([
      ["body", 1],
      ["arm", 1],
    ]);
    // The part holds only its own vertices.
    expect(parts[1]?.positions).toEqual([10, 0, 0, 11, 0, 0, 10, 1, 0]);
  });

  it("lets node and material rules win over a box", () => {
    // The pad material claims the right triangle first: the box is left with nothing.
    expect(() =>
      bakeGlb(
        sketchfabOptions(twoNodeGlb(), {
          parts: [
            { name: "pads", materials: ["pad"] },
            { name: "arm", box: nearRight },
          ],
        }),
      ),
    ).toThrow(/"arm" has no triangles/);
    const parts = bakeGlb(
      sketchfabOptions(twoNodeGlb(), {
        parts: [
          { name: "frame", nodes: ["left"] },
          { name: "arm", box: { min: [-1, -1, -1], max: [12, 2, 1] } },
        ],
      }),
    );
    expect(parts.map((part) => [part.name, triangleCount([part])])).toEqual([
      ["frame", 1],
      ["arm", 1],
    ]);
  });

  it("measures boxes in the baked file's coordinates (after centring and grounding)", () => {
    // Centred, the model spans x = -5.5..5.5: the right triangle is near x = 5.
    const parts = bakeGlb(
      sketchfabOptions(twoNodeGlb(), {
        centerXZ: true,
        groundY: true,
        parts: [{ name: "arm", box: { min: [4, -1, -1], max: [6, 2, 1] } }],
      }),
    );
    expect(parts.map((part) => part.name)).toEqual(["body", "arm"]);
    expect(Math.min(...(parts[1]?.positions.filter((_, i) => i % 3 === 0) ?? []))).toBeCloseTo(4.5);
  });

  it("drops triangles by material, node and box", () => {
    for (const drop of [{ materials: ["pad"] }, { nodes: ["right"] }, { boxes: [nearRight] }]) {
      const stats: BakeStats = {};
      const parts = bakeGlb(sketchfabOptions(twoNodeGlb(), { drop, stats }));
      expect(triangleCount(parts), JSON.stringify(drop)).toBe(1);
      expect(parts[0]?.positions.slice(0, 3)).toEqual([0, 0, 0]);
    }
    expect(() =>
      bakeGlb(sketchfabOptions(twoNodeGlb(), { drop: { materials: ["nope"] } })),
    ).toThrow(/no material called "nope"/);
  });

  it("gives a whole connected piece to the part that names its middle, whatever its material", () => {
    // The right triangle spans (10, 0, 0)..(11, 1, 0) and is of the "pad" material.
    const parts = bakeGlb(
      sketchfabOptions(twoNodeGlb(), {
        parts: [
          { name: "lever", pieces: [[10.5, 0.5, 0]] },
          { name: "pads", materials: ["pad"], box: { min: [-1, -1, -1], max: [2, 2, 1] } },
        ],
      }),
    );
    expect(parts.map((part) => [part.name, triangleCount([part])])).toEqual([
      ["lever", 1],
      ["pads", 1],
    ]);
    expect(parts[0]?.positions.slice(0, 3)).toEqual([10, 0, 0]);
    const stats: BakeStats = {};
    const dropped = bakeGlb(
      sketchfabOptions(twoNodeGlb(), { drop: { pieces: [[10.5, 0.5, 0]] }, stats }),
    );
    expect(triangleCount(dropped)).toBe(1);
    expect(stats.droppedTriangles).toBe(1);
    expect(() =>
      bakeGlb(sketchfabOptions(twoNodeGlb(), { drop: { pieces: [[4, 4, 4]] } })),
    ).toThrow(/No connected piece is centred on \(4, 4, 4\)/);
    // One piece cannot go to two parts, nor to a part and away.
    expect(() =>
      bakeGlb(
        sketchfabOptions(twoNodeGlb(), {
          parts: [{ name: "lever", pieces: [[10.5, 0.5, 0]] }],
          drop: { pieces: [[10.5, 0.5, 0]] },
        }),
      ),
    ).toThrow(/claimed twice/);
  });

  it("bakes only the kept nodes and their subtrees", () => {
    const parts = bakeGlb(sketchfabOptions(twoNodeGlb(), { keepNodes: ["right"] }));
    expect(triangleCount(parts)).toBe(1);
    expect(parts[0]?.positions.slice(0, 3)).toEqual([10, 0, 0]);
    // The whole tree below a kept node comes along.
    expect(triangleCount(bakeGlb(sketchfabOptions(twoNodeGlb(), { keepNodes: ["root"] })))).toBe(2);
    expect(() => bakeGlb(sketchfabOptions(twoNodeGlb(), { keepNodes: ["Object_99"] }))).toThrow(
      /No node called "Object_99"/,
    );
  });
});

describe("see-through materials (autoGlass)", () => {
  const blended = (alpha: number) => ({
    name: "glass",
    alphaMode: "BLEND",
    pbrMetallicRoughness: { baseColorFactor: [0.8, 0.9, 1, alpha] },
  });
  const pad = { name: "pad", pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1] } };

  it("sends blended and transmissive triangles to the glass part when asked", () => {
    const glass = bakeGlb(
      sketchfabOptions(twoNodeGlb({ materials: [blended(0.3), pad] }), { autoGlass: true }),
    );
    expect(glass.map((part) => part.name)).toEqual(["body", GLASS_PART]);
    const transmissive = bakeGlb(
      sketchfabOptions(
        twoNodeGlb({
          materials: [
            {
              name: "glass",
              extensions: { KHR_materials_transmission: { transmissionFactor: 1 } },
            },
            pad,
          ],
        }),
        { autoGlass: true },
      ),
    );
    expect(transmissive.map((part) => part.name)).toEqual(["body", GLASS_PART]);
  });

  it("keeps an opaque blended material in the body, drops an invisible one, and is off by default", () => {
    const opaque = bakeGlb(
      sketchfabOptions(twoNodeGlb({ materials: [blended(1), pad] }), { autoGlass: true }),
    );
    expect(opaque.map((part) => part.name)).toEqual(["body"]);
    const invisible = bakeGlb(
      sketchfabOptions(twoNodeGlb({ materials: [blended(0), pad] }), { autoGlass: true }),
    );
    expect(triangleCount(invisible)).toBe(1);
    const off = bakeGlb(sketchfabOptions(twoNodeGlb({ materials: [blended(0.3), pad] })));
    expect(off.map((part) => part.name)).toEqual(["body"]);
  });

  it("leaves glass a part spec claims to that part", () => {
    const parts = bakeGlb(
      sketchfabOptions(twoNodeGlb({ materials: [blended(0.3), pad] }), {
        autoGlass: true,
        parts: [{ name: "visor", materials: ["glass"] }],
      }),
    );
    expect(parts.map((part) => part.name)).toEqual(["body", "visor"]);
  });
});

describe("recolouring for the palette", () => {
  it("replaces a textured material's texture with the recolour", () => {
    const glb = twoNodeGlb({
      images: [{ uri: "colormap.png" }],
      textures: [{ source: 0 }],
      uvs: new Float32Array([0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0, 0, 0, 0, 0, 0]),
      materials: [
        { name: "frame", pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
        { name: "pad", pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1] } },
      ],
    });
    const [body] = bakeGlb(sketchfabOptions(glb, { recolor: { frame: "#00ff00" } }));
    expect(body?.colors.slice(0, 3)).toEqual([0, 1, 0]);
  });

  it("'shade' remaps keep the texel's light and dark but take the target's hue", () => {
    const red = hexToLinear("#aa0000");
    const brick = hexToLinear("#8e2b22");
    // A saturated red with a little green noise: a per-channel ratio would blow the green up.
    const noisy: [number, number, number] = [red[0], 0.02, 0];
    const multiplied = applyRemaps(noisy, [{ from: "#aa0000", to: "#8e2b22", tolerance: 0.2 }]);
    expect(multiplied[1]).toBeGreaterThan(multiplied[0]);
    const shaded = applyRemaps(noisy, [
      { from: "#aa0000", to: "#8e2b22", tolerance: 0.2, mode: "shade" },
    ]);
    expect(shaded[0] / shaded[1]).toBeCloseTo(brick[0] / brick[1], 5);
  });
});

describe("credits in asset.extras", () => {
  it("reads Sketchfab's title, author, licence and source, and splits the author", () => {
    const extras = {
      title: "Weight Bench",
      author: "Kroko.blend (https://sketchfab.com/jaromir.ternavskiy)",
      license: "CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)",
      source: "https://sketchfab.com/3d-models/weight-bench-7d3f",
    };
    const glb = glbFrom({ asset: { version: "2.0", extras }, scenes: [{ nodes: [] }] }, []);
    expect(glbCredits(glb)).toEqual(extras);
    expect(glbCredits(sourceGlb())).toBeNull();
    expect(splitAuthor(extras.author)).toEqual({
      name: "Kroko.blend",
      url: "https://sketchfab.com/jaromir.ternavskiy",
    });
    expect(splitAuthor("Someone")).toEqual({ name: "Someone", url: null });
  });
});

/**
 * A flat grid of `cells` x `cells` quads as one part, every quad with its own four vertices (as an
 * exporter splits UV islands), coloured by column halves (a colour border down the middle).
 */
function gridPart(cells: number): BakedPart {
  const part: BakedPart = { name: "body", positions: [], normals: [], colors: [], indices: [] };
  for (let x = 0; x < cells; x += 1) {
    for (let z = 0; z < cells; z += 1) {
      const first = part.positions.length / 3;
      const colour = x < cells / 2 ? [0.5, 0.1, 0.1] : [0.1, 0.1, 0.5];
      for (const [dx, dz] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        part.positions.push((x + (dx ?? 0)) / cells, 0, (z + (dz ?? 0)) / cells);
        part.normals.push(0, 1, 0);
        part.colors.push(...colour);
      }
      part.indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
    }
  }
  return part;
}

describe("simplification", () => {
  it("welds the vertices an exporter split and keeps the triangles", () => {
    const grid = gridPart(4);
    const welded = weldPart(grid);
    expect(triangleCount([welded])).toBe(triangleCount([grid]));
    // 5 x 5 grid points, the middle column twice (two colours meet there).
    expect(welded.positions.length / 3).toBe(25 + 5);
  });

  it("brings parts under the cap in proportion to their size, keeping every part", async () => {
    const big = gridPart(20);
    const small = { ...gridPart(6), name: "metal" };
    const out = await simplifyBakedParts([big, small], 200);
    expect(triangleCount(out)).toBeLessThanOrEqual(200);
    expect(out.map((part) => part.name)).toEqual(["body", "metal"]);
    const [bodyShare = 0, metalShare = 0] = triangleShares([800, 72], 200);
    expect(bodyShare + metalShare).toBeLessThanOrEqual(200);
    expect(bodyShare / metalShare).toBeCloseTo(800 / 72, 0);
  });

  it("returns parts within the cap unchanged (the bytes of the models before stage 16)", async () => {
    const grid = gridPart(3);
    const [same] = await simplifyBakedParts([grid], 100);
    expect(same).toBe(grid);
  });

  it("never lets a bake through above its cap", async () => {
    const out = await simplifyBakedParts([gridPart(10)], 50);
    expect(() => assertTriangleCap(out, 50)).not.toThrow();
    expect(() => assertTriangleCap([gridPart(10)], 50)).toThrow(/exceed the cap/);
  });
});

describe("quantized output", () => {
  const parts = bakeGlb(options({ parts: [{ name: "drawer", nodes: ["drawer"] }] }));

  it("round-trips normals to a 127th and colours to a 255th, clamping colours to 0..1", () => {
    const bright = parts.map((part) => ({ ...part, colors: part.colors.map((c) => c * 1.5) }));
    const back = readBakedGlb(writeGlb(bright, { quantize: true }));
    back.forEach((part, index) => {
      const source = bright[index];
      expect(part.indices).toEqual(source?.indices);
      part.positions.forEach((value, i) => expect(value).toBeCloseTo(source?.positions[i] ?? 0));
      part.normals.forEach((value, i) =>
        expect(Math.abs(value - (source?.normals[i] ?? 0))).toBeLessThanOrEqual(0.5 / 127 + 1e-6),
      );
      part.colors.forEach((value, i) =>
        expect(Math.abs(value - Math.min(1, source?.colors[i] ?? 0))).toBeLessThanOrEqual(
          0.5 / 255 + 1e-6,
        ),
      );
    });
  });

  it("writes byte attributes with a 4-byte stride and declares KHR_mesh_quantization", () => {
    const { json } = readGlb(writeGlb(parts, { quantize: true }));
    expect(json.extensionsRequired).toEqual(["KHR_mesh_quantization"]);
    const accessors = json.accessors as {
      componentType: number;
      normalized?: boolean;
      bufferView: number;
    }[];
    const views = json.bufferViews as { byteStride?: number }[];
    const meshes = json.meshes as { primitives: { attributes: Record<string, number> }[] }[];
    const { NORMAL = -1, COLOR_0 = -1 } = meshes[0]?.primitives[0]?.attributes ?? {};
    expect(accessors[NORMAL]).toMatchObject({ componentType: 5120, normalized: true });
    expect(accessors[COLOR_0]).toMatchObject({ componentType: 5121, normalized: true });
    expect(views[accessors[NORMAL]?.bufferView ?? -1]?.byteStride).toBe(4);
    // Without the flag the file is the float one of before.
    expect(readGlb(writeGlb(parts)).json).not.toHaveProperty("extensionsRequired");
  });

  it("packs bytes the way the loader reads them", () => {
    expect(Array.from(quantizeVec3([1, -1, 0], true))).toEqual([127, -127, 0, 0]);
    expect(Array.from(quantizeVec3([1, 0.5, 2], false))).toEqual([255, 128, 255, 0]);
  });
});
