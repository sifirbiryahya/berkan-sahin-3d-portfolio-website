/**
 * The atlas bake of a Sketchfab GLB (docs/adr/0024): one file with several materials and embedded
 * pictures, of which only the colour pictures are kept. Every picture gets a tile of the group's
 * atlas and every material of one plain colour a small swatch, so a model of six materials is drawn
 * with one material. Rows baked from the same file share its tiles.
 *
 * Nothing here touches the file system or `sharp` (`atlasRun.mjs` does), so it can be unit-tested.
 * Plain Node, so it runs on Windows and macOS (CLAUDE.md rule 12).
 */
import {
  boundsOf,
  collectPrimitives,
  FINE_PART,
  determinant3,
  hexToLinear,
  insideBox,
  linearToSrgbByte,
  multiply,
  normalMatrix,
  placementMatrix,
  readAccessor,
  readGlb,
  withoutDegenerateTriangles,
} from "./modelBake.mjs";

/** A corner this far outside a picture still belongs to it (it is clamped): sewn UV borders overshoot. */
export const UV_OVERSHOOT = 0.08;
const SPEC_GLOSS = "KHR_materials_pbrSpecularGlossiness";

/**
 * @typedef {object} TileSource what a tile shows: an embedded picture or a plain colour
 * @property {string} key unique over the group (source file and picture, or the colour)
 * @property {number | null} image index of the picture in the GLB
 * @property {readonly [number, number, number] | null} color sRGB bytes of a plain swatch
 * @property {string | undefined} material the material that asked for it (its name)
 */

/** The colour picture and the colour factor of a material (also of the old spec-gloss materials). */
function surfaceOf(json, index) {
  const material = index === undefined ? undefined : json.materials?.[index];
  const old = material?.extensions?.[SPEC_GLOSS];
  const pbr = material?.pbrMetallicRoughness ?? {};
  return {
    name: material?.name,
    texture: old?.diffuseTexture ?? pbr.baseColorTexture,
    factor: old?.diffuseFactor ?? pbr.baseColorFactor ?? [1, 1, 1, 1],
  };
}

/** The tile a primitive's material needs. `ownPictures`: the materials whose picture this row recolours. */
function tileOf(json, primitive, source, recolor, ownPictures) {
  const { name, texture, factor } = surfaceOf(json, primitive.material);
  const replacement = name === undefined ? undefined : recolor[name];
  if (texture && replacement === undefined) {
    if ((texture.texCoord ?? 0) !== 0) throw new Error(`"${name}": only TEXCOORD_0 is supported`);
    if (texture.extensions?.KHR_texture_transform) {
      throw new Error(`"${name}": a texture transform is not supported`);
    }
    const image = json.textures[texture.index].source;
    // Rows of one file share its pictures; a recoloured one is the row's own.
    const own = name !== undefined ? ownPictures[name] : undefined;
    const key = own === undefined ? `${source}#${image}` : `${source}#${image}:${own}`;
    return { key, image, color: null, material: name };
  }
  const linear = replacement === undefined ? factor : hexToLinear(replacement);
  const color = /** @type {[number, number, number]} */ (
    [0, 1, 2].map((c) => linearToSrgbByte(linear[c] ?? 1))
  );
  return { key: `rgb(${color.join(",")})`, image: null, color, material: name };
}

/**
 * The whole number to take off a triangle's three texture coordinates so they lie in 0..1: a
 * repeating picture is used one repeat at a time. A triangle that spans more than one repeat cannot
 * live in a tile: its corners are clamped, and it is counted.
 */
function repeatOf(a, b, c) {
  const low = Math.min(a, b, c);
  const high = Math.max(a, b, c);
  const shift = Math.floor((low + high) / 2);
  return { shift, clamped: low - shift < -UV_OVERSHOOT || high - shift > 1 + UV_OVERSHOOT };
}

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/**
 * Bake a GLB into one textured part in model space: node transforms, scale, yaw, centring, grounding
 * and offset applied like the vertex-colour bake. `tileIndex` names the tile of every vertex and
 * `uvs` are 0..1 inside it (`placeTileUvs` moves them into the atlas).
 *
 * @param {object} options
 * @param {string} options.name the model's id, for the messages
 * @param {string} options.source the file's name (part of the tile keys)
 * @param {Uint8Array} options.glb
 * @param {number} options.scale @param {number} options.yawDeg
 * @param {boolean} options.centerXZ @param {boolean} options.groundY
 * @param {readonly [number, number, number]} options.offset
 * @param {Readonly<Record<string, string>>} [options.recolor] material -> "#rrggbb" instead of its picture
 * @param {Readonly<Record<string, string>>} [options.ownPictures] material -> the row that recolours its picture (not shared with the file's other rows)
 * @param {import("./modelBake.mjs").DropSpec} [options.drop]
 * @param {readonly string[]} [options.keepNodes]
 * @param {{ nodes?: readonly string[], materials?: readonly string[] }} [options.lowDrop] left out of `lowPart` only (it stands where `part` does)
 * @returns {{ part: import("./glbAtlas.mjs").TiledPart, lowPart: import("./glbAtlas.mjs").TiledPart, tiles: TileSource[], clampedTriangles: number }}
 */
export function bakeGlbAtlasModel(options) {
  const label = `Model "${options.name}"`;
  const doc = readGlb(options.glb);
  const { json } = doc;
  const recolor = options.recolor ?? {};
  const ownPictures = options.ownPictures ?? {};
  const stats = { skippedPrimitives: 0 };
  const fineSpecs = options.lowDrop ? [{ name: FINE_PART, ...options.lowDrop }] : [];
  const found = collectPrimitives(doc, fineSpecs, {
    keepNodes: options.keepNodes,
    dropNodes: options.drop?.nodes,
    dropMaterials: options.drop?.materials,
    skipNonTriangles: true,
    stats,
  });
  if (found.length === 0) throw new Error(`${label}: no triangles`);
  const named = new Set(found.map(({ materialName }) => materialName));
  for (const material of Object.keys(recolor)) {
    if (!named.has(material)) throw new Error(`${label}: recolor names no material "${material}"`);
  }

  const turn = placementMatrix(options.scale, options.yawDeg);
  const part = {
    name: "body",
    positions: [],
    normals: [],
    uvs: [],
    tileIndex: [],
    indices: [],
  };
  const tiles = [];
  const tileAt = new Map();
  let clampedTriangles = 0;
  /** The vertices of the parts the low version leaves out. */
  const fine = new Set();
  for (const { primitive, matrix, node, posed, part: owner } of found) {
    const { attributes } = primitive;
    if (attributes.NORMAL === undefined) throw new Error(`${label}: node "${node}" has no normals`);
    const tile = tileOf(json, primitive, options.source, recolor, ownPictures);
    let index = tileAt.get(tile.key);
    if (index === undefined) {
      index = tiles.push(tile) - 1;
      tileAt.set(tile.key, index);
    }
    const plain = tile.image === null;
    if (!plain && attributes.TEXCOORD_0 === undefined) {
      throw new Error(`${label}: node "${node}" has a picture but no UVs`);
    }
    const world = multiply(turn, matrix);
    const normalMat = normalMatrix(world);
    const flip = determinant3(world) < 0;
    const sign = flip ? -1 : 1;
    const position = posed?.position ?? readAccessor(doc, attributes.POSITION);
    const normal = posed?.normal ?? readAccessor(doc, attributes.NORMAL);
    const uv = plain ? null : readAccessor(doc, attributes.TEXCOORD_0).array;
    const uOf = (i) => uv?.[i * 2] ?? 0;
    const vOf = (i) => uv?.[i * 2 + 1] ?? 0;
    // One vertex per source vertex and repeat of the picture it is used in.
    const copies = new Map();
    const copyOf = (i, shiftU, shiftV) => {
      const key = `${i},${shiftU},${shiftV}`;
      const known = copies.get(key);
      if (known !== undefined) return known;
      const at = part.positions.length / 3;
      copies.set(key, at);
      if (owner === FINE_PART) fine.add(at);
      const [x, y, z] = [0, 1, 2].map((c) => position.array[i * 3 + c] ?? 0);
      const [nx, ny, nz] = [0, 1, 2].map((c) => normal.array[i * 3 + c] ?? 0);
      const turned = [0, 1, 2].map(
        (r) => normalMat[r * 3] * nx + normalMat[r * 3 + 1] * ny + normalMat[r * 3 + 2] * nz,
      );
      const length = Math.hypot(...turned) || 1;
      for (let r = 0; r < 3; r += 1) {
        part.positions.push(world[r] * x + world[4 + r] * y + world[8 + r] * z + world[12 + r]);
        part.normals.push((sign * turned[r]) / length);
      }
      // The middle of a swatch: every filter tap reads the plain colour.
      if (plain) part.uvs.push(0.5, 0.5);
      else part.uvs.push(clamp01(uOf(i) - shiftU), clamp01(vOf(i) - shiftV));
      part.tileIndex.push(index);
      return at;
    };
    const indices =
      primitive.indices !== undefined
        ? readAccessor(doc, primitive.indices).array
        : Uint32Array.from({ length: position.count }, (_, i) => i);
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const corners = [indices[i], indices[i + 1], indices[i + 2]];
      const u = repeatOf(...corners.map(uOf));
      const v = repeatOf(...corners.map(vOf));
      if (!plain && (u.clamped || v.clamped)) clampedTriangles += 1;
      const [a, b, c] = corners.map((corner) =>
        copyOf(corner, plain ? 0 : u.shift, plain ? 0 : v.shift),
      );
      if (flip) part.indices.push(a, c, b);
      else part.indices.push(a, b, c);
    }
  }

  part.indices = withoutDegenerateTriangles(part);
  const place = () => {
    const { min, max } = boundsOf([compactTiled(part)]);
    const shift = [
      (options.centerXZ ? -(min[0] + max[0]) / 2 : 0) + options.offset[0],
      (options.groundY ? -min[1] : 0) + options.offset[1],
      (options.centerXZ ? -(min[2] + max[2]) / 2 : 0) + options.offset[2],
    ];
    for (let i = 0; i < part.positions.length; i += 1) part.positions[i] += shift[i % 3];
  };
  place();
  const boxes = options.drop?.boxes ?? [];
  if (boxes.length > 0) {
    const kept = [];
    for (let i = 0; i < part.indices.length; i += 3) {
      const corners = part.indices.slice(i, i + 3);
      const centre = [0, 1, 2].map(
        (axis) => corners.reduce((sum, at) => sum + part.positions[at * 3 + axis], 0) / 3,
      );
      if (!boxes.some((box) => insideBox(box, ...centre))) kept.push(...corners);
    }
    part.indices = kept;
  }
  if (part.indices.length === 0) throw new Error(`${label}: no triangles`);
  const coarse = part.indices.filter((_, i) => !fine.has(part.indices[i - (i % 3)]));
  if (options.lowDrop && coarse.length === part.indices.length) {
    throw new Error(`${label}: lowDrop leaves nothing out`);
  }
  return {
    part: compactTiled(part),
    lowPart: compactTiled({ ...part, indices: coarse }),
    tiles,
    clampedTriangles,
  };
}

/** A tiled part without the vertices no triangle uses. */
export function compactTiled(part) {
  const remap = new Map();
  const out = {
    name: part.name,
    positions: [],
    normals: [],
    uvs: [],
    tileIndex: [],
    indices: [],
  };
  for (const index of part.indices) {
    let to = remap.get(index);
    if (to === undefined) {
      to = out.tileIndex.push(part.tileIndex[index]) - 1;
      remap.set(index, to);
      for (let c = 0; c < 3; c += 1) {
        out.positions.push(part.positions[index * 3 + c]);
        out.normals.push(part.normals[index * 3 + c]);
      }
      out.uvs.push(part.uvs[index * 2], part.uvs[index * 2 + 1]);
    }
    out.indices.push(to);
  }
  return out;
}

/**
 * Move every vertex's texture coordinates into the rectangle of its tile.
 * @param {{ uvs: readonly number[], tileIndex: readonly number[] }} part
 * @param {readonly { x: number, y: number, size: number }[]} rects one per tile
 * @param {number} atlasSize pixels of the reference atlas @returns {number[]}
 */
export function placeTileUvs(part, rects, atlasSize) {
  return part.uvs.map((value, at) => {
    const rect = rects[part.tileIndex[at >> 1]];
    if (!rect) throw new Error(`Vertex ${at >> 1} names no tile`);
    return ((at % 2 === 0 ? rect.x : rect.y) + value * rect.size) / atlasSize;
  });
}
