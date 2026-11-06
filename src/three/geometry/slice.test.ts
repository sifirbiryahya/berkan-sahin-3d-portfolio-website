import { BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";

import { bakeAo, paint, paintByNormal, prepare } from "./attributes";
import { MeshBatch } from "./batch";
import { boxGeometry } from "./shapes";
import { sliceAtHeights } from "./slice";

function area(geometry: BufferGeometry): number {
  const position = geometry.getAttribute("position");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let total = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    total += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return total;
}

/** Face directions of the triangles (as a rounded string), from the winding. */
function directions(geometry: BufferGeometry): string[] {
  const position = geometry.getAttribute("position");
  const result: string[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(position, i);
    const b = new Vector3().fromBufferAttribute(position, i + 1);
    const c = new Vector3().fromBufferAttribute(position, i + 2);
    const normal = b.sub(a).cross(c.sub(a)).normalize();
    result.push(
      normal
        .toArray()
        .map((n) => Math.round(n) + 0)
        .join(","),
    );
  }
  return result;
}

function wall(): BufferGeometry {
  return paint(prepare(boxGeometry({ x: 4, y: 3, z: 1 })), "#808080");
}

describe("sliceAtHeights", () => {
  it("returns the geometry itself when there is nothing to cut", () => {
    const geometry = wall();
    expect(sliceAtHeights(geometry, [])).toBe(geometry);
  });

  it("cuts faces at the planes without changing the surface or the winding", () => {
    const geometry = wall();
    const before = area(geometry);
    const original = new Set(directions(geometry));
    const trianglesBefore = geometry.getAttribute("position").count / 3;
    const sliced = sliceAtHeights(geometry, [-0.5, 0.5]);
    expect(sliced.getAttribute("position").count / 3).toBeGreaterThan(trianglesBefore);
    expect(area(sliced)).toBeCloseTo(before, 4);
    for (const direction of directions(sliced)) expect(original.has(direction)).toBe(true);
  });

  it("keeps all attributes with the same count and puts vertices on the plane", () => {
    const sliced = sliceAtHeights(wall(), [0]);
    const count = sliced.getAttribute("position").count;
    for (const name of ["position", "normal", "uv", "color"]) {
      expect(sliced.getAttribute(name).count).toBe(count);
    }
    const position = sliced.getAttribute("position");
    let onPlane = 0;
    for (let i = 0; i < count; i += 1) {
      if (Math.abs(position.getY(i)) < 1e-6) onPlane += 1;
    }
    expect(onPlane).toBeGreaterThan(0);
  });

  it("interpolates colours along the cut edge and disposes the source", () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 2, 0], 3));
    geometry.setAttribute("color", new Float32BufferAttribute([0, 0, 0, 0, 0, 0, 1, 1, 1], 3));
    const dispose = vi.spyOn(geometry, "dispose");
    const sliced = sliceAtHeights(geometry, [1]);
    expect(dispose).toHaveBeenCalled();
    expect(sliced.getAttribute("position").count).toBe(9);
    const position = sliced.getAttribute("position");
    const color = sliced.getAttribute("color");
    for (let i = 0; i < position.count; i += 1) {
      // The colour is the height over two (0 at y = 0, 1 at y = 2).
      expect(color.getX(i)).toBeCloseTo(position.getY(i) / 2, 5);
    }
  });

  it("leaves triangles that lie on one side of the plane alone", () => {
    const geometry = wall();
    const count = geometry.getAttribute("position").count;
    expect(sliceAtHeights(geometry, [50]).getAttribute("position").count).toBe(count);
  });
});

describe("paintByNormal / bakeAo", () => {
  it("paints from the position and the face normal", () => {
    const geometry = prepare(boxGeometry({ x: 1, y: 1, z: 1 }));
    paintByNormal(geometry, (_position, normal, out) => out.setRGB(normal.y > 0.5 ? 1 : 0, 0, 0));
    const normal = geometry.getAttribute("normal");
    const color = geometry.getAttribute("color");
    for (let i = 0; i < color.count; i += 1) {
      expect(color.getX(i)).toBe(normal.getY(i) > 0.5 ? 1 : 0);
    }
  });

  it("multiplies the colours by the factor of each vertex", () => {
    const geometry = paint(prepare(boxGeometry({ x: 2, y: 2, z: 2 })), "#ffffff");
    bakeAo(geometry, (position) => (position.y > 0 ? 1 : 0.5));
    const position = geometry.getAttribute("position");
    const color = geometry.getAttribute("color");
    for (let i = 0; i < color.count; i += 1) {
      expect(color.getY(i)).toBeCloseTo(position.getY(i) > 0 ? 1 : 0.5);
    }
  });
});

describe("MeshBatch.toMesh finish hook", () => {
  it("uses the geometry the hook returns and refreshes its bounds", () => {
    const batch = new MeshBatch().add(wall());
    const mesh = batch.toMesh("walls", new MeshBasicMaterial(), {}, (merged) =>
      sliceAtHeights(merged, [0.5]),
    );
    expect(mesh.geometry.boundingSphere).not.toBeNull();
    expect(mesh.geometry.getAttribute("position").count / 3).toBeGreaterThan(12);
  });

  it("keeps the merged geometry when no hook is given", () => {
    const merged = new MeshBatch().add(wall()).toMesh("walls", new MeshBasicMaterial());
    expect(merged.geometry.getAttribute("position").count / 3).toBe(12);
  });
});
