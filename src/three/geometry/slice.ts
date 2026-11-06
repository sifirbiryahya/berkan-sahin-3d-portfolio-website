import { BufferAttribute, BufferGeometry } from "three";

/** One vertex: all attributes in one flat list (`position`, `normal`, `uv`, `color`, ...). */
type Vertex = number[];

const TRIANGLE_VERTICES = 3;
const Y = 1;

function lerpVertex(a: Vertex, b: Vertex, t: number): Vertex {
  return a.map((value, index) => value + ((b[index] ?? value) - value) * t);
}

/** Cut one triangle by the plane y = `height`; the pieces keep the winding of the original. */
function cutTriangle(triangle: readonly Vertex[], height: number): Vertex[][] {
  const below: Vertex[] = [];
  const above: Vertex[] = [];
  for (let i = 0; i < TRIANGLE_VERTICES; i += 1) {
    const current = triangle[i];
    const next = triangle[(i + 1) % TRIANGLE_VERTICES];
    if (!current || !next) continue;
    const from = (current[Y] ?? 0) - height;
    const to = (next[Y] ?? 0) - height;
    if (from >= 0) above.push(current);
    if (from <= 0) below.push(current);
    if ((from < 0 && to > 0) || (from > 0 && to < 0)) {
      const crossing = lerpVertex(current, next, from / (from - to));
      above.push(crossing);
      below.push(crossing);
    }
  }
  const pieces: Vertex[][] = [];
  for (const polygon of [below, above]) {
    // A convex polygon (a clipped triangle) fans out from its first vertex.
    const [first, ...rest] = polygon;
    if (!first) continue;
    for (let i = 0; i + 1 < rest.length; i += 1) {
      const second = rest[i];
      const third = rest[i + 1];
      if (second && third) pieces.push([first, second, third]);
    }
  }
  return pieces;
}

/**
 * Cut every triangle of a non-indexed geometry along the horizontal planes y = `heights[i]`, so a
 * vertex colour falloff (baked occlusion) has vertices to live on. All attributes are interpolated.
 * The surface does not change, only its triangles do. The source is disposed; a new geometry is
 * returned (the source itself when there is nothing to cut).
 */
export function sliceAtHeights(source: BufferGeometry, heights: readonly number[]): BufferGeometry {
  if (heights.length === 0) return source;
  const names = Object.keys(source.attributes);
  const attributes = names.map((name) => source.getAttribute(name));
  const sizes = attributes.map((attribute) => attribute.itemSize);
  const count = source.getAttribute("position").count;

  let triangles: Vertex[][] = [];
  for (let first = 0; first < count; first += TRIANGLE_VERTICES) {
    triangles.push(
      Array.from({ length: TRIANGLE_VERTICES }, (_, corner) =>
        attributes.flatMap((attribute, index) =>
          Array.from({ length: sizes[index] ?? 0 }, (__, c) =>
            attribute.getComponent(first + corner, c),
          ),
        ),
      ),
    );
  }
  for (const height of heights) triangles = triangles.flatMap((t) => cutTriangle(t, height));

  const result = new BufferGeometry();
  let offset = 0;
  names.forEach((name, index) => {
    const size = sizes[index] ?? 0;
    const data = new Float32Array(triangles.length * TRIANGLE_VERTICES * size);
    let write = 0;
    for (const triangle of triangles) {
      for (const vertex of triangle) {
        for (let c = 0; c < size; c += 1) data[write++] = vertex[offset + c] ?? 0;
      }
    }
    result.setAttribute(name, new BufferAttribute(data, size));
    offset += size;
  });
  source.dispose();
  return result;
}
