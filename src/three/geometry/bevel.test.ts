import { Box3, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { BEVEL_BOX_TRIANGLES, bevelBoxGeometry } from "./bevel";

const SIZE = { x: 0.4, y: 0.6, z: 0.2 };
const BEVEL = 0.03;
const EPSILON = 1e-6;
const VERTICES_PER_TRIANGLE = 3;

function boundsOf(geometry: ReturnType<typeof bevelBoxGeometry>): Box3 {
  geometry.computeBoundingBox();
  return geometry.boundingBox ?? new Box3();
}

describe("bevelBoxGeometry", () => {
  it("refuses a box with a side of 0 or less (the normals would divide by zero)", () => {
    expect(() => bevelBoxGeometry({ x: 0.4, y: 0, z: 0.2 }, BEVEL)).toThrow(RangeError);
    expect(() => bevelBoxGeometry({ x: -1, y: 0.6, z: 0.2 }, BEVEL)).toThrow(RangeError);
    expect(() => bevelBoxGeometry({ x: 0.4, y: 0.6, z: Number.NaN }, BEVEL)).toThrow(RangeError);
  });

  it("is a chamfered box of 44 non-indexed triangles with the attributes a part needs", () => {
    const geometry = bevelBoxGeometry(SIZE, BEVEL);
    expect(geometry.index).toBeNull();
    expect(geometry.getAttribute("position").count / VERTICES_PER_TRIANGLE).toBe(
      BEVEL_BOX_TRIANGLES,
    );
    expect(geometry.getAttribute("normal").count).toBe(geometry.getAttribute("position").count);
    expect(geometry.getAttribute("uv").count).toBe(geometry.getAttribute("position").count);
  });

  it("fills exactly the box it replaces", () => {
    const size = boundsOf(bevelBoxGeometry(SIZE, BEVEL)).getSize(new Vector3());
    expect(size.x).toBeCloseTo(SIZE.x, 6);
    expect(size.y).toBeCloseTo(SIZE.y, 6);
    expect(size.z).toBeCloseTo(SIZE.z, 6);
  });

  it("winds every triangle to face outwards and gives every vertex a unit normal", () => {
    const geometry = bevelBoxGeometry(SIZE, BEVEL, { top: 0.8, bottom: 1 });
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < position.count; i += VERTICES_PER_TRIANGLE) {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1);
      c.fromBufferAttribute(position, i + 2);
      const face = b.clone().sub(a).cross(c.clone().sub(a));
      const centre = a.clone().add(b).add(c).divideScalar(VERTICES_PER_TRIANGLE);
      // The box is centred on the origin, so a triangle facing outwards points away from it.
      expect(face.dot(centre), `triangle ${i / VERTICES_PER_TRIANGLE}`).toBeGreaterThan(0);
    }
    for (let i = 0; i < normal.count; i += 1) {
      expect(new Vector3().fromBufferAttribute(normal, i).length()).toBeCloseTo(1, 5);
    }
  });

  it("narrows towards a tapered end and stays inside the box", () => {
    const geometry = bevelBoxGeometry(SIZE, BEVEL, { top: 0.5, bottom: 1 });
    const position = geometry.getAttribute("position");
    let widestTop = 0;
    let widestBottom = 0;
    for (let i = 0; i < position.count; i += 1) {
      const x = Math.abs(position.getX(i));
      expect(x).toBeLessThanOrEqual(SIZE.x / 2 + EPSILON);
      if (position.getY(i) > SIZE.y / 2 - EPSILON) widestTop = Math.max(widestTop, x);
      if (position.getY(i) < -SIZE.y / 2 + EPSILON) widestBottom = Math.max(widestBottom, x);
    }
    expect(widestTop).toBeLessThan(widestBottom * 0.6);
  });

  it("keeps the chamfer inside a box too small for it", () => {
    const tiny = { x: 0.01, y: 0.2, z: 0.01 };
    const size = boundsOf(bevelBoxGeometry(tiny, BEVEL)).getSize(new Vector3());
    expect(size.x).toBeCloseTo(tiny.x, 6);
    expect(size.y).toBeCloseTo(tiny.y, 6);
  });
});
