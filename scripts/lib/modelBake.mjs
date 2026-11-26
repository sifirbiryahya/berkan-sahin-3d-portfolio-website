/**
 * The pure parts of `scripts/bake-models.mjs`: reading a GLB, applying its node transforms,
 * sampling a colour per vertex (palette texture or material colour) and writing a slim GLB that
 * holds only POSITION, NORMAL, COLOR_0 and indices. Nothing here touches the file system or
 * `sharp`, so it can be unit-tested (tests/scripts/modelBake.test.ts).
 *
 * Plain Node, no dependencies (CLAUDE.md rule 12): it runs on Windows and macOS.
 */

const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const GLB_HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const ALIGN = 4;
const SPACE = 0x20;

const FLOAT = 5126;
const UNSIGNED_BYTE = 5121;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;
const BYTE = 5120;
const SHORT = 5122;
const TARGET_ARRAY = 34962;
const TARGET_ELEMENT_ARRAY = 34963;
const MODE_TRIANGLES = 4;
const MAX_UINT16_VERTICES = 65535;

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const BYTES = { [FLOAT]: 4, [UNSIGNED_BYTE]: 1, [UNSIGNED_SHORT]: 2, [UNSIGNED_INT]: 4 };
const SIGNED_BYTES = { [BYTE]: 1, [SHORT]: 2 };
const NORMALIZERS = {
  [UNSIGNED_BYTE]: 255,
  [UNSIGNED_SHORT]: 65535,
  [BYTE]: 127,
  [SHORT]: 32767,
};

/** Triangles whose doubled area (the cross product's length) is below this are dropped: they draw nothing. */
const DEGENERATE_AREA = 1e-6;

/** Name of the node that holds everything not listed as a separate part. */
export const BODY_PART = "body";

const SRGB_LINEAR_CUTOFF = 0.04045;
const SRGB_LINEAR_DIVISOR = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
const BYTE_MAX = 255;
const HEX_RADIX = 16;
const HEX_COLOR = /^#([0-9a-f]{6})$/i;

/** @param {number} value 0..1 sRGB @returns {number} 0..1 linear */
export function srgbToLinear(value) {
  return value <= SRGB_LINEAR_CUTOFF
    ? value / SRGB_LINEAR_DIVISOR
    : ((value + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_GAMMA;
}

/** @param {string} hex "#rrggbb" (sRGB) @returns {[number, number, number]} linear rgb */
export function hexToLinear(hex) {
  const match = HEX_COLOR.exec(hex);
  if (!match || match[1] === undefined) throw new Error(`Not a #rrggbb colour: "${hex}"`);
  const value = Number.parseInt(match[1], HEX_RADIX);
  return [
    srgbToLinear(((value >> 16) & BYTE_MAX) / BYTE_MAX),
    srgbToLinear(((value >> 8) & BYTE_MAX) / BYTE_MAX),
    srgbToLinear((value & BYTE_MAX) / BYTE_MAX),
  ];
}

/**
 * @typedef {{ width: number, height: number, channels: number, data: Uint8Array }} RawImage
 */

/**
 * @typedef {object} Remap swaps one colour of a palette texture for another
 * @property {string} from "#rrggbb" in the source palette
 * @property {string} to "#rrggbb" it becomes
 * @property {number} tolerance how far (linear rgb distance) a texel may be from `from` and still follow it
 */

/**
 * Recolour a sampled (linear) texel: when it is within a remap's tolerance of its `from` colour it
 * is multiplied by to / from per channel, so the shades around `from` keep their relative
 * differences around `to`. The first matching remap wins.
 * @param {[number, number, number]} texel @param {readonly Remap[]} remaps
 * @returns {[number, number, number]}
 */
export function applyRemaps(texel, remaps) {
  const MIN_CHANNEL = 0.001;
  for (const remap of remaps) {
    const from = hexToLinear(remap.from);
    const distance = Math.hypot(texel[0] - from[0], texel[1] - from[1], texel[2] - from[2]);
    if (distance > remap.tolerance) continue;
    const to = hexToLinear(remap.to);
    return [0, 1, 2].map(
      (c) => (texel[c] ?? 0) * ((to[c] ?? 0) / Math.max(from[c] ?? 0, MIN_CHANNEL)),
    );
  }
  return texel;
}

/** Wrap a texture coordinate with the "repeat" rule of glTF (also for negative values). */
function wrap(value) {
  return value - Math.floor(value);
}

/**
 * The colour of a texel under nearest sampling, as LINEAR rgb. glTF puts v = 0 on the first image
 * row, so there is no flip.
 * @param {RawImage} image @param {number} u @param {number} v
 * @returns {[number, number, number]}
 */
export function sampleTexture(image, u, v) {
  const x = Math.min(image.width - 1, Math.floor(wrap(u) * image.width));
  const y = Math.min(image.height - 1, Math.floor(wrap(v) * image.height));
  const at = (y * image.width + x) * image.channels;
  const channel = (offset) => srgbToLinear((image.data[at + offset] ?? 0) / BYTE_MAX);
  return [channel(0), channel(1), channel(2)];
}

/**
 * Split a GLB into its JSON document and binary chunk.
 * @param {Uint8Array} bytes
 * @returns {{ json: any, bin: Uint8Array }}
 */
export function readGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error("Not a GLB file");
  if (view.getUint32(4, true) !== GLB_VERSION) throw new Error("Only glTF 2.0 is supported");
  const total = Math.min(view.getUint32(8, true), bytes.byteLength);
  let json = null;
  let bin = new Uint8Array(0);
  let offset = GLB_HEADER_BYTES;
  while (offset + CHUNK_HEADER_BYTES <= total) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + CHUNK_HEADER_BYTES;
    const chunk = bytes.subarray(start, start + length);
    if (type === CHUNK_JSON) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === CHUNK_BIN && bin.byteLength === 0) bin = chunk;
    offset = start + length;
  }
  if (!json) throw new Error("The GLB has no JSON chunk");
  return { json, bin };
}

/** The most elements an accessor without a buffer view (all zeros) may declare: nothing real is near it. */
const MAX_UNBACKED_ACCESSOR_COUNT = 1 << 22;

/**
 * Read an accessor as a flat array of numbers (normalised integers become floats). The declared
 * count is checked against the buffer before anything is allocated, so a file that claims a huge
 * count cannot make the script allocate gigabytes or read past its buffer.
 * @returns {{ array: Float32Array | Uint32Array, count: number, size: number }}
 */
export function readAccessor(doc, accessorIndex) {
  const { json, bin } = doc;
  const accessor = json.accessors?.[accessorIndex];
  if (!accessor) throw new Error(`Missing accessor ${accessorIndex}`);
  if (accessor.sparse) throw new Error("Sparse accessors are not supported");
  const size = COMPONENTS[accessor.type];
  const isIndex = accessor.type === "SCALAR" && !accessor.normalized;
  const componentBytes = BYTES[accessor.componentType] ?? SIGNED_BYTES[accessor.componentType];
  if (!size || !componentBytes) throw new Error(`Unsupported accessor ${accessorIndex}`);
  const count = accessor.count;
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`Accessor ${accessorIndex} has an invalid count`);
  }
  if (accessor.bufferView === undefined && count > MAX_UNBACKED_ACCESSOR_COUNT) {
    throw new Error(`Accessor ${accessorIndex} declares ${count} elements without any data`);
  }
  const bufferView =
    accessor.bufferView === undefined ? undefined : json.bufferViews?.[accessor.bufferView];
  if (accessor.bufferView !== undefined && !bufferView) {
    throw new Error(`Accessor ${accessorIndex} names a missing buffer view`);
  }
  const base = (bufferView?.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = bufferView?.byteStride ?? size * componentBytes;
  if (bufferView && count > 0) {
    const end = base + (count - 1) * stride + size * componentBytes;
    if (!Number.isFinite(end) || end > bin.byteLength) {
      throw new Error(
        `Accessor ${accessorIndex} reads ${end} bytes of a ${bin.byteLength}-byte buffer`,
      );
    }
  }
  const array = isIndex ? new Uint32Array(count * size) : new Float32Array(count * size);
  if (!bufferView) return { array, count, size };

  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const normalizer = accessor.normalized ? (NORMALIZERS[accessor.componentType] ?? 1) : 1;
  const read = (at) => {
    switch (accessor.componentType) {
      case FLOAT:
        return view.getFloat32(at, true);
      case UNSIGNED_BYTE:
        return view.getUint8(at);
      case UNSIGNED_SHORT:
        return view.getUint16(at, true);
      case UNSIGNED_INT:
        return view.getUint32(at, true);
      case BYTE:
        return view.getInt8(at);
      case SHORT:
        return view.getInt16(at, true);
      default:
        throw new Error(`Unsupported component type ${accessor.componentType}`);
    }
  };
  for (let i = 0; i < count; i += 1) {
    for (let c = 0; c < size; c += 1) {
      const value = read(base + i * stride + c * componentBytes);
      array[i * size + c] = accessor.normalized ? Math.max(value / normalizer, -1) : value;
    }
  }
  return { array, count, size };
}

/* -------- 4x4 matrices, column-major like glTF -------- */

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** @param {number[]} a @param {number[]} b a * b */
export function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0);
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/** The local matrix of a node (matrix, or translation * rotation * scale). */
export function nodeMatrix(node) {
  if (node.matrix) return [...node.matrix];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const xx = qx * qx;
  const yy = qy * qy;
  const zz = qz * qz;
  const xy = qx * qy;
  const xz = qx * qz;
  const yz = qy * qz;
  const wx = qw * qx;
  const wy = qw * qy;
  const wz = qw * qz;
  return [
    (1 - 2 * (yy + zz)) * sx,
    2 * (xy + wz) * sx,
    2 * (xz - wy) * sx,
    0,
    2 * (xy - wz) * sy,
    (1 - 2 * (xx + zz)) * sy,
    2 * (yz + wx) * sy,
    0,
    2 * (xz + wy) * sz,
    2 * (yz - wx) * sz,
    (1 - 2 * (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

/** A matrix that scales uniformly, turns about +y by `yawDeg` and then moves by `offset`. */
export function placementMatrix(scale, yawDeg, offset = [0, 0, 0]) {
  const yaw = (yawDeg * Math.PI) / 180;
  const c = Math.cos(yaw) * scale;
  const s = Math.sin(yaw) * scale;
  return [c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, offset[0], offset[1], offset[2], 1];
}

/** Cofactor matrix of the upper 3x3 (the inverse transpose up to a scale), row-major. */
export function normalMatrix(m) {
  const at = (col, row) => m[col * 4 + row] ?? 0;
  const [a, b, c] = [at(0, 0), at(1, 0), at(2, 0)];
  const [d, e, f] = [at(0, 1), at(1, 1), at(2, 1)];
  const [g, h, i] = [at(0, 2), at(1, 2), at(2, 2)];
  return [
    e * i - f * h,
    f * g - d * i,
    d * h - e * g,
    c * h - b * i,
    a * i - c * g,
    b * g - a * h,
    b * f - c * e,
    c * d - a * f,
    a * e - b * d,
  ];
}

export function determinant3(m) {
  const at = (col, row) => m[col * 4 + row] ?? 0;
  return (
    at(0, 0) * (at(1, 1) * at(2, 2) - at(2, 1) * at(1, 2)) -
    at(1, 0) * (at(0, 1) * at(2, 2) - at(2, 1) * at(0, 2)) +
    at(2, 0) * (at(0, 1) * at(1, 2) - at(1, 1) * at(0, 2))
  );
}

/**
 * @typedef {object} BakedPart
 * @property {string} name
 * @property {number[]} positions
 * @property {number[]} normals
 * @property {number[]} colors linear rgb, three numbers per vertex
 * @property {number[]} indices
 */

/**
 * @typedef {object} PartSpec a piece of a model kept as its own node
 * @property {string} name the node's name in the baked file
 * @property {string[]} [nodes] source nodes (with everything below them) that belong to it
 * @property {string[]} [materials] source materials whose triangles belong to it
 * @property {string[]} [colors] "#rrggbb" palette colours: a triangle whose first vertex samples one of them belongs to it
 *   (for colormap kits, where one material holds every colour, e.g. a lamp's glass)
 * @property {number} [colorTolerance] how far (linear rgb distance) a texel may be from a listed colour, default `COLOR_MATCH_TOLERANCE`
 */

/** Default distance (linear rgb) at which a palette texel counts as one of a part's `colors`. */
export const COLOR_MATCH_TOLERANCE = 0.02;

/**
 * A matcher for the colour parts of a model: each listed colour is converted from hex to linear rgb
 * once, here, not once per triangle. The matcher takes a linear texel and returns the name of the
 * first part with a colour within its tolerance, or undefined. A triangle without a texture counts as
 * a white texel (1, 1, 1), so it only joins a part that lists white.
 * @param {readonly PartSpec[]} partSpecs
 * @returns {(texel: [number, number, number]) => string | undefined}
 */
export function colorMatcher(partSpecs) {
  const specs = partSpecs
    .filter((spec) => (spec.colors?.length ?? 0) > 0)
    .map((spec) => ({
      name: spec.name,
      tolerance: spec.colorTolerance ?? COLOR_MATCH_TOLERANCE,
      wants: (spec.colors ?? []).map(hexToLinear),
    }));
  return (texel) => {
    for (const spec of specs) {
      for (const want of spec.wants) {
        if (
          Math.hypot(texel[0] - want[0], texel[1] - want[1], texel[2] - want[2]) <= spec.tolerance
        ) {
          return spec.name;
        }
      }
    }
    return undefined;
  };
}

/**
 * The part a texel belongs to by colour, or undefined (one-off form of `colorMatcher`; the bake
 * builds the matcher once per model).
 * @param {readonly PartSpec[]} partSpecs @param {[number, number, number]} texel
 */
export function partByColor(partSpecs, texel) {
  return colorMatcher(partSpecs)(texel);
}

/**
 * Walk the scene graph and collect every triangle primitive with the world matrix of its node and
 * the part it belongs to: the part whose `nodes` hold the node or an ancestor, else the part whose
 * `materials` hold its material, else `BODY_PART`.
 * @param {{ json: any }} doc
 * @param {readonly PartSpec[]} partSpecs
 */
export function collectPrimitives(doc, partSpecs) {
  const { json } = doc;
  const sceneIndex = json.scene ?? 0;
  const roots = json.scenes?.[sceneIndex]?.nodes ?? [];
  const found = [];
  const byNode = (nodeName) => partSpecs.find((spec) => spec.nodes?.includes(nodeName))?.name;
  const byMaterial = (materialName) =>
    partSpecs.find((spec) => spec.materials?.includes(materialName))?.name;
  const visit = (nodeIndex, parentMatrix, part) => {
    const node = json.nodes[nodeIndex];
    const matrix = multiply(parentMatrix, nodeMatrix(node));
    const here = byNode(node.name) ?? part;
    if (node.mesh !== undefined) {
      for (const primitive of json.meshes[node.mesh].primitives) {
        if ((primitive.mode ?? MODE_TRIANGLES) !== MODE_TRIANGLES) {
          throw new Error(`Node "${node.name}": only triangle primitives are supported`);
        }
        const materialName =
          primitive.material === undefined ? undefined : json.materials?.[primitive.material]?.name;
        const owner =
          here !== BODY_PART ? here : ((materialName && byMaterial(materialName)) ?? BODY_PART);
        found.push({ primitive, matrix, part: owner, node: node.name, materialName });
      }
    }
    for (const child of node.children ?? []) visit(child, matrix, here);
  };
  for (const root of roots) visit(root, IDENTITY, BODY_PART);
  return found;
}

/**
 * The linear base colour factor and the texture lookup of a material.
 * @param {any} json @param {number | undefined} materialIndex
 */
function materialColor(json, materialIndex) {
  const material = materialIndex === undefined ? undefined : json.materials?.[materialIndex];
  const pbr = material?.pbrMetallicRoughness ?? {};
  const factor = pbr.baseColorFactor ?? [1, 1, 1, 1];
  return {
    factor: [factor[0] ?? 1, factor[1] ?? 1, factor[2] ?? 1],
    texture: pbr.baseColorTexture,
  };
}

/**
 * The indices of a part without its degenerate triangles (zero area: two corners at one point, or
 * all three on a line). Kenney's kits have a few; after the transforms they are only noise.
 * @param {BakedPart} part @returns {number[]}
 */
export function withoutDegenerateTriangles(part) {
  const kept = [];
  const at = (index, axis) => part.positions[index * 3 + axis] ?? 0;
  for (let i = 0; i + 2 < part.indices.length; i += 3) {
    const [a = 0, b = 0, c = 0] = part.indices.slice(i, i + 3);
    const u = [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2)];
    const v = [at(c, 0) - at(a, 0), at(c, 1) - at(a, 1), at(c, 2) - at(a, 2)];
    const area = Math.hypot(
      (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
      (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
      (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
    );
    if (area >= DEGENERATE_AREA) kept.push(a, b, c);
  }
  return kept;
}

/**
 * Bake a GLB into parts that hold world-space (model-space after the placement) positions,
 * normals, linear vertex colours and indices.
 *
 * @param {object} options
 * @param {Uint8Array} options.glb the source file
 * @param {(imageUri: string | null, imageIndex: number) => RawImage} options.loadImage decoded image of a texture
 * @param {number} options.scale uniform scale
 * @param {number} options.yawDeg turn about +y, degrees
 * @param {boolean} options.centerXZ move the model so the middle of its footprint is x = z = 0
 * @param {boolean} options.groundY move the model so its lowest point is y = 0
 * @param {readonly [number, number, number]} options.offset metres added last (after scale, yaw, centring and grounding)
 * @param {number} options.gain colour multiplier (1 = unchanged)
 * @param {string | undefined} options.tint "#rrggbb" multiplied into every colour
 * @param {readonly Remap[]} options.remap palette colours swapped for others (colormap kits)
 * @param {Readonly<Record<string, string>>} options.recolor material name -> "#rrggbb" that replaces its colour
 * @param {readonly PartSpec[]} options.parts pieces kept as separate nodes
 * @returns {BakedPart[]} the body first, then the parts in the order given
 */
export function bakeGlb(options) {
  const doc = readGlb(options.glb);
  const { json } = doc;
  const tint = options.tint ? hexToLinear(options.tint) : [1, 1, 1];
  const turn = placementMatrix(options.scale, options.yawDeg);
  const names = [BODY_PART, ...options.parts.map((spec) => spec.name)];
  /** @type {Map<string, BakedPart>} */
  const parts = new Map(
    names.map((name) => [name, { name, positions: [], normals: [], colors: [], indices: [] }]),
  );
  const images = new Map();
  const materialsSeen = new Set();
  const colorSpecs = options.parts.filter((spec) => (spec.colors?.length ?? 0) > 0);
  const colorPartOf = colorMatcher(colorSpecs);

  for (const { primitive, matrix, part, node, materialName } of collectPrimitives(
    doc,
    options.parts,
  )) {
    const target = parts.get(part);
    if (!target) throw new Error(`No part "${part}"`);
    const world = multiply(turn, matrix);
    const normalMat = normalMatrix(world);
    const flip = determinant3(world) < 0;
    const position = readAccessor(doc, primitive.attributes.POSITION);
    if (primitive.attributes.NORMAL === undefined) {
      throw new Error(`Node "${node}" has no normals`);
    }
    const normal = readAccessor(doc, primitive.attributes.NORMAL);
    const base = materialColor(json, primitive.material);
    if (materialName) materialsSeen.add(materialName);
    const replacement = materialName ? options.recolor[materialName] : undefined;
    if (replacement) base.factor = hexToLinear(replacement);
    const uvIndex = base.texture?.texCoord ?? 0;
    const uvAttribute = primitive.attributes[`TEXCOORD_${uvIndex}`];
    const uv = base.texture && uvAttribute !== undefined ? readAccessor(doc, uvAttribute) : null;
    let image = null;
    if (base.texture) {
      const textureIndex = base.texture.index;
      if (!images.has(textureIndex)) {
        const source = json.textures[textureIndex].source;
        images.set(textureIndex, options.loadImage(json.images[source].uri ?? null, source));
      }
      image = images.get(textureIndex);
    }

    /** The palette texel of a source vertex (linear), before the remaps; white without a texture. */
    const rawTexel = (i) =>
      image && uv
        ? sampleTexture(image, uv.array[i * 2] ?? 0, uv.array[i * 2 + 1] ?? 0)
        : [1, 1, 1];

    /** Appends source vertex `i` (transformed, with its final colour) to `into`. */
    const pushVertex = (into, i) => {
      const x = position.array[i * 3] ?? 0;
      const y = position.array[i * 3 + 1] ?? 0;
      const z = position.array[i * 3 + 2] ?? 0;
      into.positions.push(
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
      const sign = flip ? -1 : 1;
      into.normals.push((sign * tx) / length, (sign * ty) / length, (sign * tz) / length);
      const texel = image && uv ? applyRemaps(rawTexel(i), options.remap) : [1, 1, 1];
      for (let c = 0; c < 3; c += 1) {
        into.colors.push(
          Math.max(0, (texel[c] ?? 1) * (base.factor[c] ?? 1) * (tint[c] ?? 1) * options.gain),
        );
      }
    };

    const indices =
      primitive.indices !== undefined
        ? readAccessor(doc, primitive.indices).array
        : Uint32Array.from({ length: position.count }, (_, i) => i);

    if (part === BODY_PART && colorSpecs.length > 0) {
      // Colour parts: each triangle goes where its first vertex's palette colour says. Vertices are
      // copied into every part that uses them.
      const copies = new Map();
      const copyOf = (into, i) => {
        let map = copies.get(into);
        if (!map) copies.set(into, (map = new Map()));
        let at = map.get(i);
        if (at === undefined) {
          at = into.positions.length / 3;
          pushVertex(into, i);
          map.set(i, at);
        }
        return at;
      };
      for (let i = 0; i + 2 < indices.length; i += 3) {
        const owner = parts.get(colorPartOf(rawTexel(indices[i] ?? 0)) ?? BODY_PART);
        const a = copyOf(owner, indices[i] ?? 0);
        const b = copyOf(owner, indices[i + 1] ?? 0);
        const c = copyOf(owner, indices[i + 2] ?? 0);
        if (flip) owner.indices.push(a, c, b);
        else owner.indices.push(a, b, c);
      }
      continue;
    }

    const first = target.positions.length / 3;
    for (let i = 0; i < position.count; i += 1) pushVertex(target, i);
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const a = (indices[i] ?? 0) + first;
      const b = (indices[i + 1] ?? 0) + first;
      const c = (indices[i + 2] ?? 0) + first;
      if (flip) target.indices.push(a, c, b);
      else target.indices.push(a, b, c);
    }
  }

  for (const part of parts.values()) part.indices = withoutDegenerateTriangles(part);
  const baked = [...parts.values()].filter((part) => part.indices.length > 0);
  for (const { name } of options.parts) {
    if (!baked.some((part) => part.name === name)) {
      throw new Error(`The part "${name}" has no triangles (check its node or material names)`);
    }
  }
  for (const [material, hex] of Object.entries(options.recolor)) {
    if (!materialsSeen.has(material)) {
      throw new Error(`recolor: no material called "${material}" (${hex})`);
    }
  }
  const { min, max } = boundsOf(baked);
  const shift = [
    (options.centerXZ ? -(min[0] + max[0]) / 2 : 0) + options.offset[0],
    (options.groundY ? -min[1] : 0) + options.offset[1],
    (options.centerXZ ? -(min[2] + max[2]) / 2 : 0) + options.offset[2],
  ];
  for (const part of baked) {
    for (let i = 0; i < part.positions.length; i += 3) {
      for (let c = 0; c < 3; c += 1) part.positions[i + c] += shift[c];
    }
  }
  return baked;
}

/** Number of triangles of the baked parts. */
export function triangleCount(parts) {
  return parts.reduce((sum, part) => sum + part.indices.length / 3, 0);
}

export function padTo(length) {
  return (ALIGN - (length % ALIGN)) % ALIGN;
}

/**
 * Write baked parts as a GLB: one node and one mesh per part (named after it), each mesh one
 * primitive with POSITION, NORMAL, COLOR_0 (float, linear) and indices. No materials, textures or
 * UVs. The same input always gives the same bytes.
 * @param {readonly BakedPart[]} parts @returns {Buffer}
 */
export function writeGlb(parts) {
  const chunks = [];
  let byteLength = 0;
  const bufferViews = [];
  const accessors = [];
  const push = (typed, target) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const padding = padTo(bytes.byteLength);
    bufferViews.push({
      buffer: 0,
      byteOffset: byteLength,
      byteLength: bytes.byteLength,
      target,
    });
    chunks.push(bytes, Buffer.alloc(padding));
    byteLength += bytes.byteLength + padding;
    return bufferViews.length - 1;
  };

  const meshes = [];
  const nodes = [];
  for (const part of parts) {
    const count = part.positions.length / 3;
    const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let i = 0; i < part.positions.length; i += 3) {
      for (let c = 0; c < 3; c += 1) {
        const value = Math.fround(part.positions[i + c]);
        bounds.min[c] = Math.min(bounds.min[c], value);
        bounds.max[c] = Math.max(bounds.max[c], value);
      }
    }
    const attribute = (data, type, target, withBounds) => {
      const view = push(Float32Array.from(data), target);
      accessors.push({
        bufferView: view,
        componentType: FLOAT,
        count,
        type,
        ...(withBounds ? { min: bounds.min, max: bounds.max } : {}),
      });
      return accessors.length - 1;
    };
    const position = attribute(part.positions, "VEC3", TARGET_ARRAY, true);
    const normal = attribute(part.normals, "VEC3", TARGET_ARRAY, false);
    const color = attribute(part.colors, "VEC3", TARGET_ARRAY, false);
    const wide = count > MAX_UINT16_VERTICES;
    const indexData = wide ? Uint32Array.from(part.indices) : Uint16Array.from(part.indices);
    const indexView = push(indexData, TARGET_ELEMENT_ARRAY);
    accessors.push({
      bufferView: indexView,
      componentType: wide ? UNSIGNED_INT : UNSIGNED_SHORT,
      count: part.indices.length,
      type: "SCALAR",
    });
    meshes.push({
      name: part.name,
      primitives: [
        {
          attributes: { POSITION: position, NORMAL: normal, COLOR_0: color },
          indices: accessors.length - 1,
          mode: MODE_TRIANGLES,
        },
      ],
    });
    nodes.push({ name: part.name, mesh: meshes.length - 1 });
  }

  const json = {
    asset: { version: "2.0", generator: "scripts/bake-models.mjs" },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, index) => index) }],
    nodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };
  return assembleGlb(json, Buffer.concat(chunks));
}

/**
 * Wrap a glTF JSON document and its binary chunk into a GLB file (the JSON padded with spaces, both
 * chunks 4-byte aligned).
 * @param {object} json @param {Buffer} bin @returns {Buffer}
 */
export function assembleGlb(json, bin) {
  const jsonBytes = Buffer.from(JSON.stringify(json), "utf8");
  const jsonPadded = Buffer.concat([jsonBytes, Buffer.alloc(padTo(jsonBytes.length), SPACE)]);
  const total =
    GLB_HEADER_BYTES + CHUNK_HEADER_BYTES + jsonPadded.length + CHUNK_HEADER_BYTES + bin.length;
  const out = Buffer.alloc(total);
  let offset = 0;
  out.writeUInt32LE(GLB_MAGIC, offset);
  out.writeUInt32LE(GLB_VERSION, offset + 4);
  out.writeUInt32LE(total, offset + 8);
  offset += GLB_HEADER_BYTES;
  out.writeUInt32LE(jsonPadded.length, offset);
  out.writeUInt32LE(CHUNK_JSON, offset + 4);
  jsonPadded.copy(out, offset + CHUNK_HEADER_BYTES);
  offset += CHUNK_HEADER_BYTES + jsonPadded.length;
  out.writeUInt32LE(bin.length, offset);
  out.writeUInt32LE(CHUNK_BIN, offset + 4);
  bin.copy(out, offset + CHUNK_HEADER_BYTES);
  return out;
}

/**
 * Read a GLB written by `writeGlb` back into parts (the round trip of the tests).
 * @param {Uint8Array} bytes @returns {BakedPart[]}
 */
export function readBakedGlb(bytes) {
  const doc = readGlb(bytes);
  return doc.json.nodes.map((node) => {
    const primitive = doc.json.meshes[node.mesh].primitives[0];
    return {
      name: node.name,
      positions: [...readAccessor(doc, primitive.attributes.POSITION).array],
      normals: [...readAccessor(doc, primitive.attributes.NORMAL).array],
      colors: [...readAccessor(doc, primitive.attributes.COLOR_0).array],
      indices: [...readAccessor(doc, primitive.indices).array],
    };
  });
}

/**
 * The external image files a GLB refers to (relative URIs), so the caller can decode them first.
 * @param {Uint8Array} bytes @returns {string[]}
 */
export function imageUrisOf(bytes) {
  const { json } = readGlb(bytes);
  return (json.images ?? []).map((image) => {
    if (typeof image.uri !== "string" || image.uri.startsWith("data:")) {
      throw new Error("Only external image files are supported");
    }
    return image.uri;
  });
}

/** The axis-aligned bounds of baked parts: { min: [x,y,z], max: [x,y,z] }. */
export function boundsOf(parts) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const part of parts) {
    for (let i = 0; i < part.positions.length; i += 3) {
      for (let c = 0; c < 3; c += 1) {
        min[c] = Math.min(min[c], part.positions[i + c]);
        max[c] = Math.max(max[c], part.positions[i + c]);
      }
    }
  }
  return { min, max };
}

/**
 * Fail when the baked parts have more triangles than the manifest allows.
 * @param {readonly BakedPart[]} parts @param {number} maxTriangles
 */
export function assertTriangleCap(parts, maxTriangles) {
  const triangles = triangleCount(parts);
  if (triangles > maxTriangles) {
    throw new Error(`${triangles} triangles exceed the cap of ${maxTriangles}`);
  }
}
