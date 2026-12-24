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
/**
 * The degenerate limit of a model that is simplified afterwards: only triangles of no area at all
 * go. Dense CAD models have many real sub-millimetre triangles; cutting them out would leave
 * cracks that the simplifier must keep as borders.
 */
export const ZERO_AREA = 1e-14;

/** Name of the node that holds everything not listed as a separate part. */
export const BODY_PART = "body";
/** Name of the part that holds what the low version leaves out (`lowDrop`), while baking. */
export const FINE_PART = "low-dropped";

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

/** @param {number} value 0..1 linear @returns {number} an sRGB byte, 0..255 */
export function linearToSrgbByte(value) {
  const clamped = Math.min(1, Math.max(0, value));
  const srgb =
    clamped <= SRGB_LINEAR_CUTOFF / SRGB_LINEAR_DIVISOR
      ? clamped * SRGB_LINEAR_DIVISOR
      : SRGB_SCALE * clamped ** (1 / SRGB_GAMMA) - SRGB_OFFSET;
  return Math.round(srgb * BYTE_MAX);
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
 * @property {"multiply" | "shade"} [mode] how the texel becomes `to` (default "multiply", see `applyRemaps`)
 */

/** Rec. 709 luminance weights (linear rgb). */
const LUMINANCE = [0.2126, 0.7152, 0.0722];
/** @param {readonly number[]} rgb linear */
function luminance(rgb) {
  return LUMINANCE.reduce((sum, weight, c) => sum + weight * (rgb[c] ?? 0), 0);
}

/**
 * Recolour a sampled (linear) texel: when it is within a remap's tolerance of its `from` colour it
 * is multiplied by to / from per channel, so the shades around `from` keep their relative
 * differences around `to`. The first matching remap wins.
 *
 * Mode "shade" gives `to` times the texel's luminance over `from`'s instead: the hue is `to`'s
 * whatever the texel's, only the light and dark of the picture stay. Use it when `from` has a
 * channel near zero (a saturated red or ochre), where the per-channel ratio blows a texel's small
 * noise in that channel up into another hue.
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
    if (remap.mode === "shade") {
      const shade = luminance(texel) / Math.max(luminance(from), MIN_CHANNEL);
      return [0, 1, 2].map((c) => (to[c] ?? 0) * shade);
    }
    return [0, 1, 2].map(
      (c) => (texel[c] ?? 0) * ((to[c] ?? 0) / Math.max(from[c] ?? 0, MIN_CHANNEL)),
    );
  }
  return texel;
}

/** glTF sampler wrap modes (WebGL enums). */
export const WRAP_REPEAT = 10497;
export const WRAP_CLAMP = 33071;
export const WRAP_MIRROR = 33648;

/**
 * Wrap a texture coordinate by a glTF sampler mode: repeat (the default; also for negative values),
 * clamp to the edge, or mirrored repeat.
 * @param {number} value @param {number} [mode]
 */
function wrap(value, mode = WRAP_REPEAT) {
  if (mode === WRAP_CLAMP) return Math.min(1, Math.max(0, value));
  if (mode === WRAP_MIRROR) {
    const period = value - 2 * Math.floor(value / 2);
    return period <= 1 ? period : 2 - period;
  }
  return value - Math.floor(value);
}

/** Offset of the nearest texel of (u, v) in the image data. */
function texelOffset(image, u, v, wrapS, wrapT) {
  const x = Math.min(image.width - 1, Math.floor(wrap(u, wrapS) * image.width));
  const y = Math.min(image.height - 1, Math.floor(wrap(v, wrapT) * image.height));
  return (y * image.width + x) * image.channels;
}

/**
 * The colour of a texel under nearest sampling, as LINEAR rgb. glTF puts v = 0 on the first image
 * row, so there is no flip. Coordinates outside 0..1 wrap by the sampler's modes (repeat by default).
 * @param {RawImage} image @param {number} u @param {number} v
 * @param {number} [wrapS] @param {number} [wrapT]
 * @returns {[number, number, number]}
 */
export function sampleTexture(image, u, v, wrapS = WRAP_REPEAT, wrapT = WRAP_REPEAT) {
  const at = texelOffset(image, u, v, wrapS, wrapT);
  const channel = (offset) => srgbToLinear((image.data[at + offset] ?? 0) / BYTE_MAX);
  return [channel(0), channel(1), channel(2)];
}

/** Number of channels of an image with an alpha channel (RGBA). */
const RGBA_CHANNELS = 4;
const ALPHA_CHANNEL = 3;

/**
 * The alpha (0..1, not gamma encoded) of the nearest texel; 1 for an image without alpha.
 * @param {RawImage} image @param {number} u @param {number} v
 * @param {number} [wrapS] @param {number} [wrapT]
 */
export function sampleAlpha(image, u, v, wrapS = WRAP_REPEAT, wrapT = WRAP_REPEAT) {
  if (image.channels < RGBA_CHANNELS) return 1;
  return (
    (image.data[texelOffset(image, u, v, wrapS, wrapT) + ALPHA_CHANNEL] ?? BYTE_MAX) / BYTE_MAX
  );
}

/**
 * The UV transform of a texture reference (`KHR_texture_transform`: offset, rotation, scale), or
 * null when it has none. As the extension defines it, uv' = translation * rotation * scale * uv,
 * the rotation matrix's columns being (cos, sin) and (-sin, cos) as in the extension's GLSL:
 *   u' = cos * sx * u - sin * sy * v + ox,   v' = sin * sx * u + cos * sy * v + oy.
 * @param {any} reference a glTF textureInfo
 * @returns {((u: number, v: number) => [number, number]) | null}
 */
export function textureTransformOf(reference) {
  const transform = reference?.extensions?.KHR_texture_transform;
  if (!transform) return null;
  const [ox = 0, oy = 0] = transform.offset ?? [0, 0];
  const [sx = 1, sy = 1] = transform.scale ?? [1, 1];
  const rotation = transform.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return (u, v) => [cos * sx * u - sin * sy * v + ox, sin * sx * u + cos * sy * v + oy];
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
 * @typedef {object} Box an axis-aligned box in the baked model's space (after scale, yaw, centring,
 *   grounding and offset: the coordinates of the baked file)
 * @property {[number, number, number]} min
 * @property {[number, number, number]} max
 */

/**
 * @typedef {object} PartSpec a piece of a model kept as its own node
 * @property {string} name the node's name in the baked file
 * @property {string[]} [nodes] source nodes (with everything below them) that belong to it
 * @property {string[]} [materials] source materials whose triangles belong to it
 * @property {string[]} [colors] "#rrggbb" palette colours: a triangle whose first vertex samples one of them belongs to it
 *   (for colormap kits, where one material holds every colour, e.g. a lamp's glass)
 * @property {number} [colorTolerance] how far (linear rgb distance) a texel may be from a listed colour, default `COLOR_MATCH_TOLERANCE`
 * @property {Box} [box] a triangle whose centroid lies inside this box belongs to it (to cut a moving
 *   piece out of a mesh that is one piece in the source)
 * @property {[number, number, number][]} [pieces] whole connected pieces of the model (a lever, a
 *   roller, a bolt), each named by the middle of its bounds in the baked file's coordinates (within
 *   `PIECE_TOLERANCE_M`). Wins over every other rule: a moving lever keeps its chrome bolts.
 */

/**
 * @typedef {object} DropSpec source triangles that are thrown away
 * @property {string[]} [materials] every triangle of these materials
 * @property {string[]} [nodes] every triangle of these nodes and everything below them
 * @property {Box[]} [boxes] every triangle whose centroid lies inside one of these boxes
 * @property {[number, number, number][]} [pieces] whole connected pieces, as `PartSpec.pieces`
 */

/**
 * @typedef {object} BakeStats what a bake left out (filled in by `bakeGlb` when given)
 * @property {number} skippedPrimitives primitives that are not triangles (lines, points)
 * @property {number} droppedTriangles triangles thrown away by `drop` or because they are invisible
 * @property {number} sourceTriangles triangles of the source primitives that were read
 */

/** Default distance (linear rgb) at which a palette texel counts as one of a part's `colors`. */
export const COLOR_MATCH_TOLERANCE = 0.02;

/** Name of the part that collects the triangles of see-through materials (`autoGlass`). */
export const GLASS_PART = "glass";
/** A blended triangle whose alpha (factor times texture, the mean of its corners) is below this is glass. */
export const GLASS_MAX_ALPHA = 0.9;
/** A blended triangle whose alpha is below this draws nothing in the source and is dropped. */
export const INVISIBLE_ALPHA = 0.02;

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

/** Is the point (x, y, z) inside the box (edges included)? @param {Box} box */
export function insideBox(box, x, y, z) {
  return (
    x >= box.min[0] &&
    x <= box.max[0] &&
    y >= box.min[1] &&
    y <= box.max[1] &&
    z >= box.min[2] &&
    z <= box.max[2]
  );
}

/**
 * @typedef {object} CollectFilter which primitives `collectPrimitives` gives back
 * @property {readonly string[]} [keepNodes] only these nodes and everything below them (all when absent)
 * @property {readonly string[]} [dropNodes] not these nodes nor anything below them
 * @property {readonly string[]} [dropMaterials] not the primitives of these materials
 * @property {boolean} [skipNonTriangles] skip lines and points (counted in `stats`) instead of failing
 * @property {BakeStats} [stats]
 */

/** The world matrix of every node of the scene, by node index. */
function worldMatrices(json) {
  const world = new Map();
  const visit = (index, parent) => {
    const matrix = multiply(parent, nodeMatrix(json.nodes[index]));
    world.set(index, matrix);
    for (const child of json.nodes[index].children ?? []) visit(child, matrix);
  };
  for (const root of json.scenes?.[json.scene ?? 0]?.nodes ?? []) visit(root, IDENTITY);
  return world;
}

/**
 * The vertices of a skinned primitive in the pose the file stands in (a sitting teddy bear is stored
 * lying in its bind pose): each vertex moved by its joints. The result is in world space, so the
 * node's own matrix no longer applies (glTF 2.0, "Skins").
 */
function posed(doc, skin, primitive, world) {
  const { attributes } = primitive;
  const read = (name) => readAccessor(doc, attributes[name]);
  const [position, normal, joints, weights] = ["POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0"].map(
    read,
  );
  const inverse = readAccessor(doc, skin.inverseBindMatrices).array;
  const bones = skin.joints.map((joint, index) =>
    multiply(world.get(joint), [...inverse.slice(index * 16, index * 16 + 16)]),
  );
  const out = { positions: [], normals: [] };
  for (let i = 0; i < position.count; i += 1) {
    const blend = new Array(16).fill(0);
    for (let k = 0; k < 4; k += 1) {
      const weight = weights.array[i * 4 + k] ?? 0;
      const bone = bones[joints.array[i * 4 + k] ?? 0];
      if (weight > 0) for (let m = 0; m < 16; m += 1) blend[m] += weight * bone[m];
    }
    const turn = normalMatrix(blend);
    const [x, y, z] = [0, 1, 2].map((c) => position.array[i * 3 + c] ?? 0);
    const [nx, ny, nz] = [0, 1, 2].map((c) => normal.array[i * 3 + c] ?? 0);
    for (let r = 0; r < 3; r += 1) {
      out.positions.push(blend[r] * x + blend[4 + r] * y + blend[8 + r] * z + blend[12 + r]);
      out.normals.push(turn[r * 3] * nx + turn[r * 3 + 1] * ny + turn[r * 3 + 2] * nz);
    }
  }
  return {
    position: { array: out.positions, count: position.count, size: 3 },
    normal: { array: out.normals, count: position.count, size: 3 },
  };
}

/**
 * Walk the scene graph and collect every triangle primitive with the world matrix of its node and
 * the part it belongs to: the part whose `nodes` hold the node or an ancestor, else the part whose
 * `materials` hold its material, else `BODY_PART`. The filter keeps a subtree (`keepNodes`) or
 * leaves nodes and materials out (`dropNodes`, `dropMaterials`); a name in it that the file does not
 * have is an error (a typo would otherwise bake the wrong thing).
 * @param {{ json: any }} doc
 * @param {readonly PartSpec[]} partSpecs
 * @param {CollectFilter} [filter]
 */
export function collectPrimitives(doc, partSpecs, filter = {}) {
  const { json } = doc;
  const sceneIndex = json.scene ?? 0;
  const roots = json.scenes?.[sceneIndex]?.nodes ?? [];
  const found = [];
  const keep = filter.keepNodes ?? [];
  const dropNodes = filter.dropNodes ?? [];
  const dropMaterials = filter.dropMaterials ?? [];
  const nodeNames = new Set((json.nodes ?? []).map((node) => node.name));
  const materialNames = new Set((json.materials ?? []).map((material) => material.name));
  for (const name of [...keep, ...dropNodes]) {
    if (!nodeNames.has(name)) throw new Error(`No node called "${name}"`);
  }
  for (const name of dropMaterials) {
    if (!materialNames.has(name)) throw new Error(`drop: no material called "${name}"`);
  }
  const byNode = (nodeName) => partSpecs.find((spec) => spec.nodes?.includes(nodeName))?.name;
  const byMaterial = (materialName) =>
    partSpecs.find((spec) => spec.materials?.includes(materialName))?.name;
  const world = (json.skins ?? []).length > 0 ? worldMatrices(json) : null;
  const visit = (nodeIndex, parentMatrix, part, kept) => {
    const node = json.nodes[nodeIndex];
    if (dropNodes.includes(node.name)) return;
    const matrix = multiply(parentMatrix, nodeMatrix(node));
    const here = byNode(node.name) ?? part;
    const inside = kept || keep.includes(node.name);
    if (node.mesh !== undefined && inside) {
      for (const primitive of json.meshes[node.mesh].primitives) {
        if ((primitive.mode ?? MODE_TRIANGLES) !== MODE_TRIANGLES) {
          if (!filter.skipNonTriangles) {
            throw new Error(`Node "${node.name}": only triangle primitives are supported`);
          }
          if (filter.stats) filter.stats.skippedPrimitives += 1;
          continue;
        }
        const materialName =
          primitive.material === undefined ? undefined : json.materials?.[primitive.material]?.name;
        if (materialName !== undefined && dropMaterials.includes(materialName)) continue;
        const owner =
          here !== BODY_PART ? here : ((materialName && byMaterial(materialName)) ?? BODY_PART);
        const base = { primitive, part: owner, node: node.name, materialName };
        const skin = node.skin === undefined ? undefined : json.skins?.[node.skin];
        if (skin && world && primitive.attributes.JOINTS_0 !== undefined) {
          found.push({ ...base, matrix: IDENTITY, posed: posed(doc, skin, primitive, world) });
        } else found.push({ ...base, matrix });
      }
    }
    for (const child of node.children ?? []) visit(child, matrix, here, inside);
  };
  for (const root of roots) visit(root, IDENTITY, BODY_PART, keep.length === 0);
  return found;
}

/**
 * The linear base colour factor, the alpha and the texture lookup of a material.
 * @param {any} json @param {number | undefined} materialIndex
 */
function materialColor(json, materialIndex) {
  const material = materialIndex === undefined ? undefined : json.materials?.[materialIndex];
  const pbr = material?.pbrMetallicRoughness ?? {};
  const factor = pbr.baseColorFactor ?? [1, 1, 1, 1];
  const transmission = material?.extensions?.KHR_materials_transmission;
  return {
    factor: [factor[0] ?? 1, factor[1] ?? 1, factor[2] ?? 1],
    alpha: factor[3] ?? 1,
    texture: pbr.baseColorTexture,
    blend: material?.alphaMode === "BLEND",
    transmissive: transmission !== undefined && (transmission.transmissionFactor ?? 0) > 0,
  };
}

/**
 * The indices of a part without its degenerate triangles (zero area: two corners at one point, or
 * all three on a line). Kenney's kits have a few; after the transforms they are only noise.
 * @param {BakedPart} part @param {number} [minDoubledArea] the limit (default `DEGENERATE_AREA`)
 * @returns {number[]}
 */
export function withoutDegenerateTriangles(part, minDoubledArea = DEGENERATE_AREA) {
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
    if (area >= minDoubledArea) kept.push(a, b, c);
  }
  return kept;
}

/** The source positions of a primitive moved by `world` (three numbers per vertex). */
function transformPositions(position, world) {
  const out = new Float64Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.array[i * 3] ?? 0;
    const y = position.array[i * 3 + 1] ?? 0;
    const z = position.array[i * 3 + 2] ?? 0;
    out[i * 3] = (world[0] ?? 0) * x + (world[4] ?? 0) * y + (world[8] ?? 0) * z + (world[12] ?? 0);
    out[i * 3 + 1] =
      (world[1] ?? 0) * x + (world[5] ?? 0) * y + (world[9] ?? 0) * z + (world[13] ?? 0);
    out[i * 3 + 2] =
      (world[2] ?? 0) * x + (world[6] ?? 0) * y + (world[10] ?? 0) * z + (world[14] ?? 0);
  }
  return out;
}

/** Positions this close (metres) are one point when a part is thickened. */
const THICKEN_WELD_M = 1e-4;

/**
 * Thin parts made thicker: every vertex moves `byM` out along the normal of its point (the mean of
 * the normals of all corners there, so faces that meet stay joined). No triangle is added.
 * @param {ArrayLike<number>} positions three numbers per vertex, in metres
 * @param {ArrayLike<number>} normals the same, unit length
 * @param {number} byM
 * @returns {Float64Array} the new positions
 */
export function thickenPositions(positions, normals, byM) {
  const keyOf = (i) =>
    [0, 1, 2].map((c) => Math.round(positions[i * 3 + c] / THICKEN_WELD_M)).join(",");
  const sums = new Map();
  const count = positions.length / 3;
  for (let i = 0; i < count; i += 1) {
    const key = keyOf(i);
    const sum = sums.get(key) ?? [0, 0, 0];
    for (let c = 0; c < 3; c += 1) sum[c] += normals[i * 3 + c];
    sums.set(key, sum);
  }
  const out = Float64Array.from(positions);
  for (let i = 0; i < count; i += 1) {
    const sum = sums.get(keyOf(i));
    const length = Math.hypot(...sum);
    if (length === 0) continue;
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] += (sum[c] / length) * byM;
  }
  return out;
}

/** The normals of a primitive turned by `matrix` (the normal matrix of its place), unit length. */
function worldNormals(normal, matrix, sign) {
  const out = new Float64Array(normal.count * 3);
  for (let i = 0; i < normal.count; i += 1) {
    const [x, y, z] = [0, 1, 2].map((c) => normal.array[i * 3 + c] ?? 0);
    const turned = [0, 1, 2].map(
      (r) => matrix[r * 3] * x + matrix[r * 3 + 1] * y + matrix[r * 3 + 2] * z,
    );
    const length = Math.hypot(...turned) || 1;
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] = (sign * turned[c]) / length;
  }
  return out;
}

/** How far (metres, per axis) the middle of a connected piece may be from the point that names it. */
export const PIECE_TOLERANCE_M = 0.004;
/** Vertices this close (metres) are one point when the connected pieces are found. */
const PIECE_WELD_M = 5e-4;
/** The owner of the pieces that are thrown away. */
const DROPPED = Symbol("dropped");

/**
 * Finds the connected pieces of a model (triangles that share a point, whatever mesh or material
 * they come from) and who claims them: a lookup from an entry of `prepared` and one of its vertices to
 * the claiming part's name, `DROPPED`, or undefined.
 * @param {{ positions: Float64Array, indices: ArrayLike<number> }[]} prepared
 * @param {readonly number[]} shift the placement shift (the points are in the baked file's coordinates)
 * @param {readonly { owner: string | symbol, points: readonly (readonly [number, number, number])[] }[]} claims
 * @returns {(entry: number, vertex: number) => string | symbol | undefined}
 */
function claimPieces(prepared, shift, claims) {
  const points = new Map();
  const welded = prepared.map(({ positions }) => {
    const ids = new Int32Array(positions.length / 3);
    for (let i = 0; i < ids.length; i += 1) {
      const key = [0, 1, 2].map((c) => Math.round(positions[i * 3 + c] / PIECE_WELD_M)).join(",");
      let id = points.get(key);
      if (id === undefined) points.set(key, (id = points.size));
      ids[i] = id;
    }
    return ids;
  });
  const parent = Int32Array.from({ length: points.size }, (_, i) => i);
  const find = (start) => {
    let at = start;
    while (parent[at] !== at) at = parent[at] = parent[parent[at]];
    return at;
  };
  prepared.forEach(({ indices }, entry) => {
    const ids = welded[entry];
    for (let i = 0; i + 2 < indices.length; i += 3) {
      parent[find(ids[indices[i]])] = find(ids[indices[i + 1]]);
      parent[find(ids[indices[i + 1]])] = find(ids[indices[i + 2]]);
    }
  });
  const bounds = new Map();
  prepared.forEach(({ positions, indices }, entry) => {
    for (const vertex of indices) {
      const root = find(welded[entry][vertex]);
      let box = bounds.get(root);
      if (!box) {
        bounds.set(
          root,
          (box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }),
        );
      }
      for (let c = 0; c < 3; c += 1) {
        const value = positions[vertex * 3 + c] + shift[c];
        box.min[c] = Math.min(box.min[c], value);
        box.max[c] = Math.max(box.max[c], value);
      }
    }
  });
  const owners = new Map();
  for (const { owner, points: named } of claims) {
    for (const point of named) {
      let found = false;
      for (const [root, { min, max }] of bounds) {
        const near = point.every(
          (value, c) => Math.abs((min[c] + max[c]) / 2 - value) <= PIECE_TOLERANCE_M,
        );
        if (!near) continue;
        found = true;
        if (owners.has(root) && owners.get(root) !== owner) {
          throw new Error(`The piece centred on (${point.join(", ")}) is claimed twice`);
        }
        owners.set(root, owner);
      }
      if (!found) throw new Error(`No connected piece is centred on (${point.join(", ")})`);
    }
  }
  return (entry, vertex) => owners.get(find(welded[entry][vertex]));
}

/**
 * Bake a GLB into parts that hold world-space (model-space after the placement) positions,
 * normals, linear vertex colours and indices.
 *
 * Where a triangle goes, first rule that applies wins:
 *   1. `drop` (nodes, materials, pieces, boxes): thrown away;
 *   1b. a part whose `pieces` name the connected piece it belongs to;
 *   2. a part whose `nodes` hold its node or an ancestor;
 *   3. a part whose `materials` hold its material;
 *   4. a part whose `box` holds its centroid (in the order of `parts`);
 *   5. a part whose `colors` hold the texel of its first corner;
 *   6. with `autoGlass`: the `glass` part when its material is transmissive, or blended with an
 *      alpha (factor times texture, the mean of the corners) below `GLASS_MAX_ALPHA` (a blended
 *      triangle below `INVISIBLE_ALPHA` draws nothing and is dropped);
 *   7. the body.
 * Boxes and pieces (`drop.boxes`, `PartSpec.box`, `pieces`) are in the coordinates of the baked file: the centring and
 * grounding are measured on every triangle that rules 1's nodes and materials keep, before any box
 * is applied, and are not measured again after a box drops triangles.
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
 * @param {Readonly<Record<string, string>>} options.recolor material name -> "#rrggbb" that replaces its colour (and its texture)
 * @param {readonly PartSpec[]} options.parts pieces kept as separate nodes
 * @param {DropSpec} [options.drop] triangles thrown away
 * @param {readonly string[]} [options.keepNodes] bake only these nodes and everything below them
 * @param {boolean} [options.autoGlass] see-through triangles go to the `glass` part (default off)
 * @param {BakeStats} [options.stats] filled in with what was left out
 * @param {number} [options.minDoubledArea] triangles below this doubled area are dropped (default `DEGENERATE_AREA`)
 * @returns {BakedPart[]} the body first, then the parts in the order given (then `glass`)
 */
export function bakeGlb(options) {
  const doc = readGlb(options.glb);
  const { json } = doc;
  const stats = options.stats ?? {};
  stats.skippedPrimitives = 0;
  stats.droppedTriangles = 0;
  stats.sourceTriangles = 0;
  const tint = options.tint ? hexToLinear(options.tint) : [1, 1, 1];
  const turn = placementMatrix(options.scale, options.yawDeg);
  const names = [BODY_PART, ...options.parts.map((spec) => spec.name)];
  /** @type {Map<string, BakedPart>} */
  const parts = new Map(
    names.map((name) => [name, { name, positions: [], normals: [], colors: [], indices: [] }]),
  );
  const partNamed = (name) => {
    let part = parts.get(name);
    if (!part) {
      part = { name, positions: [], normals: [], colors: [], indices: [] };
      parts.set(name, part);
    }
    return part;
  };
  const images = new Map();
  const materialsSeen = new Set();
  const colorSpecs = options.parts.filter((spec) => (spec.colors?.length ?? 0) > 0);
  const colorPartOf = colorMatcher(colorSpecs);
  const boxSpecs = options.parts.filter((spec) => spec.box !== undefined);
  const dropBoxes = options.drop?.boxes ?? [];
  const pieceClaims = [
    ...options.parts.map((spec) => ({ owner: spec.name, points: spec.pieces ?? [] })),
    { owner: DROPPED, points: options.drop?.pieces ?? [] },
  ].filter(({ points }) => points.length > 0);
  const usesBoxes = boxSpecs.length > 0 || dropBoxes.length > 0 || pieceClaims.length > 0;
  const autoGlass = options.autoGlass === true;

  const primitives = collectPrimitives(doc, options.parts, {
    keepNodes: options.keepNodes,
    dropNodes: options.drop?.nodes,
    dropMaterials: options.drop?.materials,
    skipNonTriangles: true,
    stats,
  });
  if (primitives.length === 0) throw new Error("No triangles to bake");
  const prepared = primitives.map((found) => ({
    ...found,
    world: multiply(turn, found.matrix),
    position: found.posed?.position ?? readAccessor(doc, found.primitive.attributes.POSITION),
  }));
  for (const entry of prepared) entry.positions = transformPositions(entry.position, entry.world);
  const thicken = options.thicken;
  if (thicken) {
    const chosen = prepared.filter(({ materialName }) => thicken.materials.includes(materialName));
    if (chosen.length === 0) throw new Error("lowThicken names no material of the model");
    for (const entry of chosen) {
      const normal = entry.posed?.normal ?? readAccessor(doc, entry.primitive.attributes.NORMAL);
      const sign = determinant3(entry.world) < 0 ? -1 : 1;
      const turned = worldNormals(normal, normalMatrix(entry.world), sign);
      entry.positions = thickenPositions(entry.positions, turned, thicken.byM);
    }
  }

  /** The placement shift (centring, grounding, offset) of a set of points. */
  const shiftOf = (min, max) => [
    (options.centerXZ ? -(min[0] + max[0]) / 2 : 0) + options.offset[0],
    (options.groundY ? -min[1] : 0) + options.offset[1],
    (options.centerXZ ? -(min[2] + max[2]) / 2 : 0) + options.offset[2],
  ];
  // Boxes need the final coordinates before any triangle is placed: measured on every kept vertex.
  let boxShift = null;
  if (usesBoxes) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    // Only the vertices a triangle uses: meshes may share one big vertex buffer.
    for (const { primitive, positions } of prepared) {
      const used =
        primitive.indices !== undefined
          ? readAccessor(doc, primitive.indices).array
          : Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
      for (const index of used) {
        for (let c = 0; c < 3; c += 1) {
          min[c] = Math.min(min[c], positions[index * 3 + c]);
          max[c] = Math.max(max[c], positions[index * 3 + c]);
        }
      }
    }
    boxShift = shiftOf(min, max);
  }
  const pieceOwner =
    pieceClaims.length === 0
      ? null
      : claimPieces(
          prepared.map(({ primitive, positions }) => ({
            positions,
            indices:
              primitive.indices !== undefined
                ? readAccessor(doc, primitive.indices).array
                : Uint32Array.from({ length: positions.length / 3 }, (_, i) => i),
          })),
          boxShift,
          pieceClaims,
        );

  for (const [
    entryIndex,
    { primitive, part, node, materialName, world, position, positions, posed: pose },
  ] of prepared.entries()) {
    const normalMat = normalMatrix(world);
    const flip = determinant3(world) < 0;
    if (primitive.attributes.NORMAL === undefined) {
      throw new Error(`Node "${node}" has no normals`);
    }
    const normal = pose?.normal ?? readAccessor(doc, primitive.attributes.NORMAL);
    const vertexColor =
      primitive.attributes.COLOR_0 === undefined
        ? null
        : readAccessor(doc, primitive.attributes.COLOR_0);
    const base = materialColor(json, primitive.material);
    if (materialName) materialsSeen.add(materialName);
    const replacement = materialName ? options.recolor[materialName] : undefined;
    if (replacement) {
      // A recoloured material is one flat colour: its texture goes too (logos, prints, patterns).
      base.factor = hexToLinear(replacement);
    }
    const texture = replacement ? undefined : base.texture;
    const transform = textureTransformOf(texture);
    const uvIndex = texture?.extensions?.KHR_texture_transform?.texCoord ?? texture?.texCoord ?? 0;
    const uvAttribute = primitive.attributes[`TEXCOORD_${uvIndex}`];
    const uv = texture && uvAttribute !== undefined ? readAccessor(doc, uvAttribute) : null;
    let image = null;
    let wrapS = WRAP_REPEAT;
    let wrapT = WRAP_REPEAT;
    if (texture) {
      const textureIndex = texture.index;
      const textureDef = json.textures[textureIndex];
      if (!images.has(textureIndex)) {
        const source = textureDef.source;
        images.set(textureIndex, options.loadImage(json.images[source].uri ?? null, source));
      }
      image = images.get(textureIndex);
      const sampler =
        textureDef.sampler === undefined ? undefined : json.samplers?.[textureDef.sampler];
      wrapS = sampler?.wrapS ?? WRAP_REPEAT;
      wrapT = sampler?.wrapT ?? WRAP_REPEAT;
    }
    /** The texture coordinate of source vertex `i`, after the texture transform. */
    const uvOf = (i) => {
      const u = uv?.array[i * 2] ?? 0;
      const v = uv?.array[i * 2 + 1] ?? 0;
      return transform ? transform(u, v) : [u, v];
    };

    /** The palette texel of a source vertex (linear), before the remaps; white without a texture. */
    const rawTexel = (i) => {
      if (!image || !uv) return [1, 1, 1];
      const [u, v] = uvOf(i);
      return sampleTexture(image, u, v, wrapS, wrapT);
    };
    /** The alpha of a source vertex: the factor times the texture's alpha. */
    const alphaOf = (i) => {
      if (!image || !uv) return base.alpha;
      const [u, v] = uvOf(i);
      return base.alpha * sampleAlpha(image, u, v, wrapS, wrapT);
    };

    /** Appends source vertex `i` (transformed, with its final colour) to `into`. */
    const pushVertex = (into, i) => {
      into.positions.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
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
        // COLOR_0 multiplies the base colour (glTF), linear like it.
        const vertex =
          vertexColor === null ? 1 : (vertexColor.array[i * vertexColor.size + c] ?? 1);
        into.colors.push(
          Math.max(
            0,
            (texel[c] ?? 1) * (base.factor[c] ?? 1) * (tint[c] ?? 1) * options.gain * vertex,
          ),
        );
      }
    };

    const indices =
      primitive.indices !== undefined
        ? readAccessor(doc, primitive.indices).array
        : Uint32Array.from({ length: position.count }, (_, i) => i);
    stats.sourceTriangles += Math.floor(indices.length / 3);

    // Rules 4 to 6 only apply to triangles no node or material rule has claimed.
    const unclaimed = part === BODY_PART;
    const glassWhole = autoGlass && unclaimed && base.transmissive;
    const glassByAlpha = autoGlass && unclaimed && !glassWhole && base.blend;
    const perTriangle =
      dropBoxes.length > 0 ||
      pieceOwner !== null ||
      (unclaimed && (colorSpecs.length > 0 || boxSpecs.length > 0 || glassByAlpha));

    if (perTriangle) {
      // Each triangle goes where the rules say. Vertices are copied into every part that uses them.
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
      const centroid = (a, b, c) =>
        [0, 1, 2].map(
          (axis) =>
            (positions[a * 3 + axis] + positions[b * 3 + axis] + positions[c * 3 + axis]) / 3 +
            (boxShift?.[axis] ?? 0),
        );
      for (let i = 0; i + 2 < indices.length; i += 3) {
        const ia = indices[i] ?? 0;
        const ib = indices[i + 1] ?? 0;
        const ic = indices[i + 2] ?? 0;
        let ownerName = part;
        const claimed = pieceOwner?.(entryIndex, ia);
        if (claimed === DROPPED) {
          stats.droppedTriangles += 1;
          continue;
        }
        if (typeof claimed === "string") {
          const owner = partNamed(claimed);
          const corners = [copyOf(owner, ia), copyOf(owner, ib), copyOf(owner, ic)];
          if (flip) owner.indices.push(corners[0], corners[2], corners[1]);
          else owner.indices.push(...corners);
          continue;
        }
        if (usesBoxes) {
          const [x, y, z] = centroid(ia, ib, ic);
          if (dropBoxes.some((box) => insideBox(box, x, y, z))) {
            stats.droppedTriangles += 1;
            continue;
          }
          if (unclaimed) {
            const boxed = boxSpecs.find((spec) => spec.box && insideBox(spec.box, x, y, z));
            if (boxed) ownerName = boxed.name;
          }
        }
        if (unclaimed && ownerName === BODY_PART) {
          ownerName = colorPartOf(rawTexel(ia)) ?? BODY_PART;
        }
        if (ownerName === BODY_PART && glassWhole) ownerName = GLASS_PART;
        if (ownerName === BODY_PART && glassByAlpha) {
          const alpha = (alphaOf(ia) + alphaOf(ib) + alphaOf(ic)) / 3;
          if (alpha < INVISIBLE_ALPHA) {
            stats.droppedTriangles += 1;
            continue;
          }
          if (alpha < GLASS_MAX_ALPHA) ownerName = GLASS_PART;
        }
        const owner = partNamed(ownerName);
        const a = copyOf(owner, ia);
        const b = copyOf(owner, ib);
        const c = copyOf(owner, ic);
        if (flip) owner.indices.push(a, c, b);
        else owner.indices.push(a, b, c);
      }
      continue;
    }

    const target = partNamed(glassWhole ? GLASS_PART : part);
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

  for (const part of parts.values()) {
    part.indices = withoutDegenerateTriangles(part, options.minDoubledArea);
  }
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
  if (baked.length === 0) throw new Error("No triangles left to bake");
  // A bake that leaves triangles out (boxes, drop, keepNodes) keeps only the vertices still used, so
  // the bounds (and the centring) are those of what is drawn. The other bakes keep their old bytes.
  const leavesOut = usesBoxes || options.drop !== undefined || options.keepNodes !== undefined;
  const out = leavesOut ? baked.map(compactPart) : baked;
  let shift = boxShift;
  if (!shift) {
    const { min, max } = boundsOf(out);
    shift = shiftOf(min, max);
  }
  for (const part of out) {
    for (let i = 0; i < part.positions.length; i += 3) {
      for (let c = 0; c < 3; c += 1) part.positions[i + c] += shift[c];
    }
  }
  return out;
}

/**
 * A part without the vertices no triangle uses (after triangles moved to other parts or were
 * dropped), in the order the triangles first use them.
 * @param {BakedPart} part @returns {BakedPart}
 */
export function compactPart(part) {
  const remap = new Map();
  const out = { name: part.name, positions: [], normals: [], colors: [], indices: [] };
  for (const index of part.indices) {
    let at = remap.get(index);
    if (at === undefined) {
      at = remap.size;
      remap.set(index, at);
      for (let c = 0; c < 3; c += 1) {
        out.positions.push(part.positions[index * 3 + c]);
        out.normals.push(part.normals[index * 3 + c]);
        out.colors.push(part.colors[index * 3 + c]);
      }
    }
    out.indices.push(at);
  }
  return out;
}

/** Number of triangles of the baked parts. */
export function triangleCount(parts) {
  return parts.reduce((sum, part) => sum + part.indices.length / 3, 0);
}

export function padTo(length) {
  return (ALIGN - (length % ALIGN)) % ALIGN;
}

/** Stride of a quantized vertex attribute: three bytes and one of padding (glTF aligns elements to 4 bytes). */
export const QUANTIZED_STRIDE = 4;
const SIGNED_BYTE_MAX = 127;
/** The extension that lets NORMAL be a normalised byte (three's GLTFLoader reads it). */
export const MESH_QUANTIZATION = "KHR_mesh_quantization";

/**
 * Three components per vertex packed into bytes with a padding byte: signed (-1..1 -> -127..127) or
 * unsigned (0..1 -> 0..255), rounded, clamped.
 * @param {readonly number[]} data @param {boolean} signed @returns {Int8Array | Uint8Array}
 */
export function quantizeVec3(data, signed) {
  const count = data.length / 3;
  const out = signed
    ? new Int8Array(count * QUANTIZED_STRIDE)
    : new Uint8Array(count * QUANTIZED_STRIDE);
  for (let i = 0; i < count; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      const value = data[i * 3 + c] ?? 0;
      out[i * QUANTIZED_STRIDE + c] = signed
        ? Math.round(Math.min(1, Math.max(-1, value)) * SIGNED_BYTE_MAX)
        : Math.round(Math.min(1, Math.max(0, value)) * BYTE_MAX);
    }
  }
  return out;
}

/**
 * Write baked parts as a GLB: one node and one mesh per part (named after it), each mesh one
 * primitive with POSITION, NORMAL, COLOR_0 (float, linear) and indices. No materials, textures or
 * UVs. The same input always gives the same bytes.
 *
 * With `quantize`, NORMAL is a normalised signed byte and COLOR_0 a normalised unsigned byte (each
 * three bytes and a padding byte per vertex, `byteStride` 4), which needs `KHR_mesh_quantization`
 * for the normals; the file is about half the size. Colours above 1 are clamped.
 * @param {readonly BakedPart[]} parts @param {{ quantize?: boolean }} [options] @returns {Buffer}
 */
export function writeGlb(parts, options = {}) {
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
    const packed = (data, signed) => {
      accessors.push({
        bufferView: push(quantizeVec3(data, signed), TARGET_ARRAY, QUANTIZED_STRIDE),
        componentType: signed ? BYTE : UNSIGNED_BYTE,
        normalized: true,
        count,
        type: "VEC3",
      });
      return accessors.length - 1;
    };
    const normal = quantize
      ? packed(part.normals, true)
      : attribute(part.normals, "VEC3", TARGET_ARRAY, false);
    const color = quantize
      ? packed(part.colors, false)
      : attribute(part.colors, "VEC3", TARGET_ARRAY, false);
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
    ...(quantize
      ? { extensionsUsed: [MESH_QUANTIZATION], extensionsRequired: [MESH_QUANTIZATION] }
      : {}),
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
 * @typedef {object} ImageSource one picture of a GLB, as the caller must decode it
 * @property {number} index the image index in the glTF
 * @property {string} [uri] an external file (relative to the GLB)
 * @property {Uint8Array} [bytes] the encoded picture embedded in the GLB (a buffer view)
 */

/**
 * The pictures a GLB holds or refers to: external files (relative URIs) and pictures embedded in
 * its binary chunk (`bufferView` images, as Sketchfab exports them). A `data:` URI is refused.
 * @param {Uint8Array} bytes @returns {ImageSource[]}
 */
export function imageSourcesOf(bytes) {
  const { json, bin } = readGlb(bytes);
  return (json.images ?? []).map((image, index) => {
    if (image.bufferView !== undefined) {
      const view = json.bufferViews?.[image.bufferView];
      const start = view?.byteOffset ?? 0;
      const end = start + (view?.byteLength ?? 0);
      if (!view || end > bin.byteLength) {
        throw new Error(`Image ${index} names a missing or too long buffer view`);
      }
      return { index, bytes: bin.subarray(start, end) };
    }
    if (typeof image.uri !== "string" || image.uri.startsWith("data:")) {
      throw new Error("Only external image files and embedded (buffer view) images are supported");
    }
    return { index, uri: image.uri };
  });
}

/**
 * The external image files a GLB refers to (relative URIs), so the caller can decode them first.
 * Embedded pictures are not listed (see `imageSourcesOf`).
 * @param {Uint8Array} bytes @returns {string[]}
 */
export function imageUrisOf(bytes) {
  return imageSourcesOf(bytes).flatMap((source) => (source.uri === undefined ? [] : [source.uri]));
}

/**
 * The credits a GLB carries in `asset.extras` (Sketchfab writes title, author, license and source
 * there), or null when it has none.
 * @param {Uint8Array} bytes
 * @returns {{ title: string, author: string, license: string, source: string } | null}
 */
export function glbCredits(bytes) {
  const extras = readGlb(bytes).json.asset?.extras;
  if (!extras || typeof extras !== "object") return null;
  const text = (key) => (typeof extras[key] === "string" ? extras[key] : "");
  const credits = {
    title: text("title"),
    author: text("author"),
    license: text("license"),
    source: text("source"),
  };
  return credits.author && credits.source ? credits : null;
}

/**
 * Split a Sketchfab author string, "Name (https://sketchfab.com/user)", into the name and the
 * profile link (null when there is none).
 * @param {string} author @returns {{ name: string, url: string | null }}
 */
export function splitAuthor(author) {
  const match = /^(.*?)\s*\((https:\/\/[^)\s]+)\)\s*$/.exec(author);
  return match
    ? { name: (match[1] ?? "").trim(), url: match[2] ?? null }
    : { name: author.trim(), url: null };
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

/**
 * The geometry the low version is simplified from: the whole model placed as usual (so it stands
 * where the full version stands), then without the parts of `lowDrop` (rows of bulbs, joint balls):
 * they would take most of the few triangles and the shape itself would fall apart.
 * @param {Parameters<typeof bakeGlb>[0]} options
 * @param {{ nodes?: readonly string[], materials?: readonly string[] }} lowDrop
 * @returns {BakedPart[]}
 */
export function bakeWithoutFine(options, lowDrop) {
  const parts = bakeGlb({ ...options, parts: [...options.parts, { name: FINE_PART, ...lowDrop }] });
  const coarse = parts.filter((part) => part.name !== FINE_PART);
  if (coarse.length === parts.length) throw new Error("lowDrop leaves nothing out");
  return coarse.map(compactPart);
}
