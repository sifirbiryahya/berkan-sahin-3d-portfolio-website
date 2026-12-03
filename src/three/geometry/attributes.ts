import {
  BufferAttribute,
  Color,
  Float32BufferAttribute,
  Vector3,
  type BufferGeometry,
  type ColorRepresentation,
} from "three";

/** Every part that is merged carries exactly these attributes. */
export const PART_ATTRIBUTES = ["position", "normal", "uv", "color"] as const;

const KEPT = new Set<string>(PART_ATTRIBUTES);
const COLOR_SIZE = 3;
const UV_SIZE = 2;

/** Number of vertices of a geometry. */
export function vertexCount(geometry: BufferGeometry): number {
  return geometry.getAttribute("position").count;
}

/** The component getters of an attribute (they turn normalised integers back into -1..1 or 0..1). */
const COMPONENT_GETTERS = ["getX", "getY", "getZ", "getW"] as const;

/**
 * Turn every attribute that is not a plain float array into one: normalised integers (the
 * quantized normals and colours of a baked model, docs/adr/0023) become their float values, and
 * interleaved or strided attributes become packed ones. Merging needs every part in the same form.
 */
export function floatAttributes(geometry: BufferGeometry): BufferGeometry {
  for (const name of Object.keys(geometry.attributes)) {
    const attribute = geometry.getAttribute(name);
    if (
      attribute instanceof BufferAttribute &&
      attribute.array instanceof Float32Array &&
      !attribute.normalized
    ) {
      continue;
    }
    const { count, itemSize } = attribute;
    const data = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i += 1) {
      for (let c = 0; c < itemSize; c += 1) {
        const getter = COMPONENT_GETTERS[c];
        data[i * itemSize + c] = getter ? attribute[getter](i) : 0;
      }
    }
    geometry.setAttribute(name, new BufferAttribute(data, itemSize));
  }
  return geometry;
}

/**
 * Make a geometry mergeable: non-indexed (flat faces, one triangle = three vertices), only the
 * position/normal/uv/color attributes as plain floats (quantized ones are converted), normals
 * computed when missing, uv zero when missing. Replaces an indexed input (the input is disposed).
 */
export function prepare(source: BufferGeometry): BufferGeometry {
  let geometry = source;
  if (source.index) {
    geometry = source.toNonIndexed();
    source.dispose();
  }
  for (const name of Object.keys(geometry.attributes)) {
    if (!KEPT.has(name)) geometry.deleteAttribute(name);
  }
  floatAttributes(geometry);
  if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
  if (!geometry.hasAttribute("uv")) {
    geometry.setAttribute(
      "uv",
      new Float32BufferAttribute(new Float32Array(vertexCount(geometry) * UV_SIZE), UV_SIZE),
    );
  }
  return geometry;
}

const scratchColor = new Color();

/** Give every vertex the same colour (linear vertex colours; hex strings are read as sRGB). */
export function paint(geometry: BufferGeometry, color: ColorRepresentation): BufferGeometry {
  scratchColor.set(color);
  const count = vertexCount(geometry);
  const data = new Float32Array(count * COLOR_SIZE);
  for (let i = 0; i < count; i += 1) {
    data[i * COLOR_SIZE] = scratchColor.r;
    data[i * COLOR_SIZE + 1] = scratchColor.g;
    data[i * COLOR_SIZE + 2] = scratchColor.b;
  }
  geometry.setAttribute("color", new BufferAttribute(data, COLOR_SIZE));
  return geometry;
}

const scratchPosition = new Vector3();

/** Colour every vertex from its position: `colorAt` writes into `out`. */
export function paintBy(
  geometry: BufferGeometry,
  colorAt: (position: Vector3, out: Color) => void,
): BufferGeometry {
  const position = geometry.getAttribute("position");
  const count = position.count;
  const data = new Float32Array(count * COLOR_SIZE);
  for (let i = 0; i < count; i += 1) {
    scratchPosition.fromBufferAttribute(position, i);
    colorAt(scratchPosition, scratchColor);
    data[i * COLOR_SIZE] = scratchColor.r;
    data[i * COLOR_SIZE + 1] = scratchColor.g;
    data[i * COLOR_SIZE + 2] = scratchColor.b;
  }
  geometry.setAttribute("color", new BufferAttribute(data, COLOR_SIZE));
  return geometry;
}

const scratchNormal = new Vector3();

/** Like `paintBy`, but the face normal of the vertex is known too (baked lighting). */
export function paintByNormal(
  geometry: BufferGeometry,
  colorAt: (position: Vector3, normal: Vector3, out: Color) => void,
): BufferGeometry {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const count = position.count;
  const data = new Float32Array(count * COLOR_SIZE);
  for (let i = 0; i < count; i += 1) {
    scratchPosition.fromBufferAttribute(position, i);
    scratchNormal.fromBufferAttribute(normal, i);
    colorAt(scratchPosition, scratchNormal, scratchColor);
    data[i * COLOR_SIZE] = scratchColor.r;
    data[i * COLOR_SIZE + 1] = scratchColor.g;
    data[i * COLOR_SIZE + 2] = scratchColor.b;
  }
  geometry.setAttribute("color", new BufferAttribute(data, COLOR_SIZE));
  return geometry;
}

/**
 * Bake ambient occlusion: multiply the vertex colours by `factorAt(position, normal)` (1 = open,
 * below 1 = darker). The geometry must already be painted. The factor is evaluated once per vertex.
 */
export function bakeAo(
  geometry: BufferGeometry,
  factorAt: (position: Vector3, normal: Vector3) => number,
): BufferGeometry {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const color = geometry.getAttribute("color");
  for (let i = 0; i < position.count; i += 1) {
    scratchPosition.fromBufferAttribute(position, i);
    scratchNormal.fromBufferAttribute(normal, i);
    const factor = factorAt(scratchPosition, scratchNormal);
    color.setXYZ(i, color.getX(i) * factor, color.getY(i) * factor, color.getZ(i) * factor);
  }
  color.needsUpdate = true;
  return geometry;
}
