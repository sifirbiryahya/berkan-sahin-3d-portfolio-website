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

/**
 * Make a geometry mergeable: non-indexed (flat faces, one triangle = three vertices), only the
 * position/normal/uv/color attributes, normals computed when missing, uv zero when missing.
 * Replaces an indexed input (the input is disposed).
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
