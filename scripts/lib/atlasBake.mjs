/**
 * The pure parts of the texture atlas bake (docs/adr/0022): reading a textured glTF (JSON, external
 * .bin), placing it, checking its UVs, simplifying it with meshoptimizer, laying tiles out in an
 * atlas, moving UVs into a tile and writing the slim GLB (POSITION, NORMAL, TEXCOORD_0, indices).
 * Nothing here touches the file system or `sharp` (the pixel work is in `atlasPack.mjs`), so it can
 * be unit-tested (tests/scripts/atlasBake.test.ts).
 *
 * `meshoptimizer` is a dev dependency used only here, offline; it never reaches the browser.
 * Plain Node, so it runs on Windows and macOS (CLAUDE.md rule 12).
 */
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

import {
  assembleGlb,
  boundsOf,
  collectPrimitives,
  determinant3,
  MESH_QUANTIZATION,
  multiply,
  normalMatrix,
  padTo,
  placementMatrix,
  QUANTIZED_STRIDE,
  quantizeVec3,
  readAccessor,
  readGlb,
  withoutDegenerateTriangles,
} from "./modelBake.mjs";

const FLOAT = 5126;
const BYTE = 5120;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;
const TARGET_ARRAY = 34962;
const TARGET_ELEMENT_ARRAY = 34963;
const MODE_TRIANGLES = 4;
const MAX_UINT16_VERTICES = 65535;
/** A texture coordinate 0..1 as a normalised unsigned short (1/65535 of an atlas: far below a pixel). */
const UV_STEPS = 65535;
const INDICES_PER_TRIANGLE = 3;
const MISSING_VERTEX = 0xffffffff;

/** A UV may leave 0..1 by this much (export rounding) and is clamped back in. */
export const UV_EPSILON = 1e-4;
/**
 * How strongly the simplifier keeps normals and texture coordinates in place (meshoptimizer's
 * attribute weights: a change of 1/weight over a distance d counts like a move of d).
 */
const NORMAL_WEIGHT = 1;
const UV_WEIGHT = 1;
/** The simplifier's error limit is relative to the model's size; 1 means "reach the target count". */
const SIMPLIFY_ERROR_LIMIT = 1;
const SIMPLIFY_FLAGS = ["Prune"];
const FORBIDDEN_EXTENSIONS = [
  "KHR_texture_transform",
  "KHR_draco_mesh_compression",
  "EXT_meshopt_compression",
];

/**
 * @typedef {object} AtlasPart a model as the atlas bake keeps it
 * @property {string} name
 * @property {number[]} positions
 * @property {number[]} normals
 * @property {number[]} uvs two numbers per vertex, v = 0 on the first image row (glTF)
 * @property {number[]} indices
 */

/**
 * @typedef {object} TextureUris the model's texture files (relative to the glTF), null when it has none
 * @property {string | null} color
 * @property {string | null} normal
 * @property {string | null} orm occlusion (R), roughness (G), metalness (B)
 */

/** Number of triangles of a part. @param {{ indices: readonly number[] }} part */
export function atlasTriangleCount(part) {
  return part.indices.length / INDICES_PER_TRIANGLE;
}

/** The image file a glTF texture reference points to, or null for no reference. */
function imageUriOf(json, reference, label) {
  if (!reference) return null;
  if ((reference.texCoord ?? 0) !== 0) throw new Error(`${label}: only TEXCOORD_0 is supported`);
  const source = json.textures?.[reference.index]?.source;
  const uri = source === undefined ? undefined : json.images?.[source]?.uri;
  if (typeof uri !== "string" || uri.startsWith("data:")) {
    throw new Error(`${label}: only external image files are supported`);
  }
  return uri;
}

/**
 * Bake a textured glTF into one part in model space: node transforms, scale, yaw, centring and
 * grounding applied like the vertex-colour bake, UVs kept as they are (they are moved into the
 * atlas later). Fails, naming the model, when the UVs leave 0..1 (a tiling texture cannot live in
 * an atlas tile) or when the model uses more than one material.
 *
 * @param {object} options
 * @param {string} options.name the model's id, for the error messages
 * @param {object} options.gltf the glTF JSON document
 * @param {Uint8Array} options.bin its one external buffer
 * @param {number} options.scale @param {number} options.yawDeg
 * @param {boolean} options.centerXZ @param {boolean} options.groundY
 * @param {readonly [number, number, number]} options.offset
 * @returns {{ part: AtlasPart, textures: TextureUris }}
 */
export function bakeAtlasModel(options) {
  const { name, gltf: json, bin } = options;
  const label = `Model "${name}"`;
  if ((json.buffers ?? []).length !== 1) throw new Error(`${label}: expected exactly one buffer`);
  for (const extension of json.extensionsUsed ?? []) {
    if (FORBIDDEN_EXTENSIONS.includes(extension)) {
      throw new Error(`${label}: the extension ${extension} is not supported`);
    }
  }
  const doc = { json, bin };
  const found = collectPrimitives(doc, []);
  if (found.length === 0) throw new Error(`${label}: no triangles`);
  const materials = new Set(found.map(({ primitive }) => primitive.material));
  if (materials.size > 1) {
    throw new Error(`${label}: uses ${materials.size} materials, one texture set per model only`);
  }
  const [materialIndex] = [...materials];
  const material = materialIndex === undefined ? undefined : json.materials?.[materialIndex];
  const pbr = material?.pbrMetallicRoughness ?? {};
  const textures = {
    color: imageUriOf(json, pbr.baseColorTexture, `${label} base colour`),
    normal: imageUriOf(json, material?.normalTexture, `${label} normal`),
    orm: imageUriOf(json, pbr.metallicRoughnessTexture, `${label} metallic-roughness`),
  };

  const turn = placementMatrix(options.scale, options.yawDeg);
  /** @type {AtlasPart} */
  const part = { name: "body", positions: [], normals: [], uvs: [], indices: [] };
  for (const { primitive, matrix, node } of found) {
    if ((primitive.mode ?? MODE_TRIANGLES) !== MODE_TRIANGLES) {
      throw new Error(`${label}: only triangle primitives are supported`);
    }
    const { attributes } = primitive;
    if (attributes.NORMAL === undefined) throw new Error(`${label}: node "${node}" has no normals`);
    if (attributes.TEXCOORD_0 === undefined) throw new Error(`${label}: node "${node}" has no UVs`);
    const world = multiply(turn, matrix);
    const normalMat = normalMatrix(world);
    const flip = determinant3(world) < 0;
    const sign = flip ? -1 : 1;
    const position = readAccessor(doc, attributes.POSITION);
    const normal = readAccessor(doc, attributes.NORMAL);
    const uv = readAccessor(doc, attributes.TEXCOORD_0);
    const first = part.positions.length / 3;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.array[i * 3] ?? 0;
      const y = position.array[i * 3 + 1] ?? 0;
      const z = position.array[i * 3 + 2] ?? 0;
      part.positions.push(
        (world[0] ?? 0) * x + (world[4] ?? 0) * y + (world[8] ?? 0) * z + (world[12] ?? 0),
        (world[1] ?? 0) * x + (world[5] ?? 0) * y + (world[9] ?? 0) * z + (world[13] ?? 0),
        (world[2] ?? 0) * x + (world[6] ?? 0) * y + (world[10] ?? 0) * z + (world[14] ?? 0),
      );
      const nx = normal.array[i * 3] ?? 0;
      const ny = normal.array[i * 3 + 1] ?? 0;
      const nz = normal.array[i * 3 + 2] ?? 0;
      const tx = (normalMat[0] ?? 0) * nx + (normalMat[1] ?? 0) * ny + (normalMat[2] ?? 0) * nz;
      const ty = (normalMat[3] ?? 0) * nx + (normalMat[4] ?? 0) * ny + (normalMat[5] ?? 0) * nz;
      const tz = (normalMat[6] ?? 0) * nx + (normalMat[7] ?? 0) * ny + (normalMat[8] ?? 0) * nz;
      const length = Math.hypot(tx, ty, tz) || 1;
      part.normals.push((sign * tx) / length, (sign * ty) / length, (sign * tz) / length);
      part.uvs.push(uv.array[i * 2] ?? 0, uv.array[i * 2 + 1] ?? 0);
    }
    const indices =
      primitive.indices !== undefined
        ? readAccessor(doc, primitive.indices).array
        : Uint32Array.from({ length: position.count }, (_, i) => i);
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const a = (indices[i] ?? 0) + first;
      const b = (indices[i + 1] ?? 0) + first;
      const c = (indices[i + 2] ?? 0) + first;
      if (flip) part.indices.push(a, c, b);
      else part.indices.push(a, b, c);
    }
  }

  part.indices = withoutDegenerateTriangles(part);
  if (part.indices.length === 0) throw new Error(`${label}: no triangles`);
  assertUvsInRange(part, name);
  const { min, max } = boundsOf([part]);
  const shift = [
    (options.centerXZ ? -(min[0] + max[0]) / 2 : 0) + options.offset[0],
    (options.groundY ? -min[1] : 0) + options.offset[1],
    (options.centerXZ ? -(min[2] + max[2]) / 2 : 0) + options.offset[2],
  ];
  for (let i = 0; i < part.positions.length; i += 3) {
    for (let c = 0; c < 3; c += 1) part.positions[i + c] += shift[c];
  }
  return { part, textures };
}

/**
 * Fail, naming the model, when a UV lies outside 0..1 (beyond a tiny epsilon); otherwise clamp the
 * rounding noise back into 0..1.
 * @param {AtlasPart} part @param {string} name
 */
export function assertUvsInRange(part, name) {
  for (let i = 0; i < part.uvs.length; i += 1) {
    const value = part.uvs[i] ?? 0;
    if (!(value >= -UV_EPSILON && value <= 1 + UV_EPSILON)) {
      const vertex = Math.floor(i / 2);
      throw new Error(
        `Model "${name}": UV ${value.toFixed(4)} of vertex ${vertex} is outside 0..1 ` +
          "(a tiling texture cannot live in an atlas tile; pick another model)",
      );
    }
    part.uvs[i] = Math.min(1, Math.max(0, value));
  }
}

/**
 * Simplify a part to at most `targetTriangles` triangles with meshoptimizer (normals and UVs
 * are kept in the error measure, so the texture does not swim). A part at or below the target is
 * returned unchanged. The simplifier may stop above the target when the topology (UV seams) holds
 * it back; the caller's cap check reports that.
 * @param {AtlasPart} part @param {number} targetTriangles @returns {Promise<AtlasPart>}
 */
export async function simplifyPart(part, targetTriangles) {
  if (atlasTriangleCount(part) <= targetTriangles) return part;
  await MeshoptSimplifier.ready;
  const count = part.positions.length / 3;
  const attributes = new Float32Array(count * 5);
  for (let i = 0; i < count; i += 1) {
    attributes.set(part.normals.slice(i * 3, i * 3 + 3), i * 5);
    attributes.set(part.uvs.slice(i * 2, i * 2 + 2), i * 5 + 3);
  }
  const indices = Uint32Array.from(part.indices);
  const [simplified] = MeshoptSimplifier.simplifyWithAttributes(
    indices,
    Float32Array.from(part.positions),
    3,
    attributes,
    5,
    [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, UV_WEIGHT, UV_WEIGHT],
    null,
    targetTriangles * INDICES_PER_TRIANGLE,
    SIMPLIFY_ERROR_LIMIT,
    SIMPLIFY_FLAGS,
  );
  const [remap, unique] = MeshoptSimplifier.compactMesh(simplified);
  const out = {
    name: part.name,
    positions: new Array(unique * 3),
    normals: new Array(unique * 3),
    uvs: new Array(unique * 2),
    indices: [...simplified],
  };
  for (let i = 0; i < count; i += 1) {
    const to = remap[i] ?? MISSING_VERTEX;
    if (to === MISSING_VERTEX) continue;
    for (let c = 0; c < 3; c += 1) {
      out.positions[to * 3 + c] = part.positions[i * 3 + c];
      out.normals[to * 3 + c] = part.normals[i * 3 + c];
    }
    out.uvs[to * 2] = part.uvs[i * 2];
    out.uvs[to * 2 + 1] = part.uvs[i * 2 + 1];
  }
  return out;
}

/* -------- the atlas layout -------- */

/**
 * @typedef {object} Placement where a model's tile sits in the reference atlas
 * @property {string} id
 * @property {number} col first cell column
 * @property {number} row first cell row
 * @property {number} cells edge of the tile in cells (a tile is cells x cells)
 */

/**
 * Place tiles in a grid of cells, in the order given: each takes the first free square of its own
 * size (aligned to it), scanning row by row. The same input always gives the same layout.
 * @param {readonly { id: string, cells: number }[]} tiles @param {number} gridCells cells per edge
 * @returns {Placement[]}
 */
export function placeTiles(tiles, gridCells) {
  const used = Array.from({ length: gridCells }, () => new Array(gridCells).fill(false));
  const free = (row, col, cells) => {
    for (let r = row; r < row + cells; r += 1) {
      for (let c = col; c < col + cells; c += 1) if (used[r]?.[c] !== false) return false;
    }
    return true;
  };
  return tiles.map(({ id, cells }) => {
    if (!Number.isInteger(cells) || cells < 1 || cells > gridCells) {
      throw new Error(
        `Model "${id}": a tile of ${cells} cells does not fit a ${gridCells}-cell atlas`,
      );
    }
    for (let row = 0; row + cells <= gridCells; row += cells) {
      for (let col = 0; col + cells <= gridCells; col += cells) {
        if (!free(row, col, cells)) continue;
        for (let r = row; r < row + cells; r += 1) {
          for (let c = col; c < col + cells; c += 1) used[r][c] = true;
        }
        return { id, col, row, cells };
      }
    }
    throw new Error(`Model "${id}": the atlas is full (${gridCells} x ${gridCells} cells)`);
  });
}

/**
 * The pixel rectangle of a tile's picture in the reference atlas: the tile minus its padding on
 * every side.
 * @param {Placement} placement @param {number} tile pixels per cell @param {number} padding pixels
 * @returns {{ x: number, y: number, size: number }}
 */
export function innerRect(placement, tile, padding) {
  return {
    x: placement.col * tile + padding,
    y: placement.row * tile + padding,
    size: placement.cells * tile - 2 * padding,
  };
}

/**
 * Move UVs (0..1 over the model's own texture) into its tile of the atlas: u' = (x + u * size) /
 * atlasSize, the same for v (glTF puts v = 0 on the first image row, and so does the atlas).
 * @param {readonly number[]} uvs @param {{ x: number, y: number, size: number }} rect
 * @param {number} atlasSize pixels of the reference atlas @returns {number[]}
 */
export function remapUvs(uvs, rect, atlasSize) {
  return uvs.map((value, index) => {
    const origin = index % 2 === 0 ? rect.x : rect.y;
    return (origin + value * rect.size) / atlasSize;
  });
}

/* -------- the GLB -------- */

/**
 * Write a part as a GLB: one node named after it, one mesh, one primitive with POSITION, NORMAL,
 * TEXCOORD_0 and indices. No material and no image (the atlas material comes from the code). The
 * same input always gives the same bytes. With `quantize` the normals are normalised bytes and the UVs
 * normalised shorts (`KHR_mesh_quantization`), which cuts the file by about 40 %.
 * @param {AtlasPart} part @param {{ quantize?: boolean }} [options] @returns {Buffer}
 */
export function writeAtlasGlb(part, options = {}) {
  const quantize = options.quantize === true;
  const chunks = [];
  let byteLength = 0;
  const bufferViews = [];
  const accessors = [];
  const push = (typed, target, byteStride) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const padding = padTo(bytes.byteLength);
    bufferViews.push({
      buffer: 0,
      byteOffset: byteLength,
      byteLength: bytes.byteLength,
      ...(byteStride === undefined ? {} : { byteStride }),
      target,
    });
    chunks.push(bytes, Buffer.alloc(padding));
    byteLength += bytes.byteLength + padding;
    return bufferViews.length - 1;
  };
  const count = part.positions.length / 3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < part.positions.length; i += 3) {
    for (let c = 0; c < 3; c += 1) {
      const value = Math.fround(part.positions[i + c]);
      min[c] = Math.min(min[c], value);
      max[c] = Math.max(max[c], value);
    }
  }
  const attribute = (data, type, bounds) => {
    accessors.push({
      bufferView: push(Float32Array.from(data), TARGET_ARRAY),
      componentType: FLOAT,
      count,
      type,
      ...(bounds ? { min, max } : {}),
    });
    return accessors.length - 1;
  };
  const position = attribute(part.positions, "VEC3", true);
  const packed = (data, type, componentType, byteStride) => {
    accessors.push({
      bufferView: push(data, TARGET_ARRAY, byteStride),
      componentType,
      normalized: true,
      count,
      type,
    });
    return accessors.length - 1;
  };
  const normal = quantize
    ? packed(quantizeVec3(part.normals, true), "VEC3", BYTE, QUANTIZED_STRIDE)
    : attribute(part.normals, "VEC3", false);
  const uv = quantize
    ? packed(
        Uint16Array.from(part.uvs, (value) => Math.round(value * UV_STEPS)),
        "VEC2",
        UNSIGNED_SHORT,
      )
    : attribute(part.uvs, "VEC2", false);
  const wide = count > MAX_UINT16_VERTICES;
  const indexData = wide ? Uint32Array.from(part.indices) : Uint16Array.from(part.indices);
  accessors.push({
    bufferView: push(indexData, TARGET_ELEMENT_ARRAY),
    componentType: wide ? UNSIGNED_INT : UNSIGNED_SHORT,
    count: part.indices.length,
    type: "SCALAR",
  });
  const json = {
    asset: { version: "2.0", generator: "scripts/bake-models.mjs" },
    ...(quantize
      ? { extensionsUsed: [MESH_QUANTIZATION], extensionsRequired: [MESH_QUANTIZATION] }
      : {}),
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: part.name, mesh: 0 }],
    meshes: [
      {
        name: part.name,
        primitives: [
          {
            attributes: { POSITION: position, NORMAL: normal, TEXCOORD_0: uv },
            indices: accessors.length - 1,
            mode: MODE_TRIANGLES,
          },
        ],
      },
    ],
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };
  return assembleGlb(json, Buffer.concat(chunks));
}

/**
 * Read a GLB written by `writeAtlasGlb` back (the round trip of the tests).
 * @param {Uint8Array} bytes @returns {AtlasPart}
 */
export function readAtlasGlb(bytes) {
  const doc = readGlb(bytes);
  const node = doc.json.nodes[0];
  const primitive = doc.json.meshes[node.mesh].primitives[0];
  return {
    name: node.name,
    positions: [...readAccessor(doc, primitive.attributes.POSITION).array],
    normals: [...readAccessor(doc, primitive.attributes.NORMAL).array],
    uvs: [...readAccessor(doc, primitive.attributes.TEXCOORD_0).array],
    indices: [...readAccessor(doc, primitive.indices).array],
  };
}
