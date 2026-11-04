import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";

import { PART_ATTRIBUTES, paint, paintBy, prepare } from "./attributes";
import { MeshBatch } from "./batch";
import { disposeObject3D } from "./dispose";
import { instanceMatrix, instantiate } from "./instantiate";
import { mergeOrThrow } from "./merge";
import { between, mulberry32 } from "./rng";
import {
  boxGeometry,
  coneGeometry,
  flipWinding,
  icosphereGeometry,
  jitterVertices,
  place,
} from "./shapes";
import { convexSolid, trianglesGeometry } from "./solid";
import { applyPlanarUV, applyWorldUV } from "./uv";

const TILE = 4;

function triangleNormal(geometry: BufferGeometry, triangle: number): Vector3 {
  const position = geometry.getAttribute("position");
  const a = new Vector3().fromBufferAttribute(position, triangle * 3);
  const b = new Vector3().fromBufferAttribute(position, triangle * 3 + 1);
  const c = new Vector3().fromBufferAttribute(position, triangle * 3 + 2);
  return b.sub(a).cross(c.sub(a)).normalize();
}

function ready(geometry: BufferGeometry): BufferGeometry {
  return paint(prepare(geometry), "#ffffff");
}

describe("mulberry32", () => {
  it("is deterministic and stays in [0, 1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const values = Array.from({ length: 50 }, () => a());
    expect(values).toEqual(Array.from({ length: 50 }, () => b()));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(mulberry32(43)()).not.toBe(values[0]);
  });

  it("between() maps into the range", () => {
    const random = mulberry32(1);
    for (let i = 0; i < 20; i += 1) {
      const v = between(random, 5, 7);
      expect(v).toBeGreaterThanOrEqual(5);
      expect(v).toBeLessThan(7);
    }
  });
});

describe("prepare / paint / boxGeometry", () => {
  it("makes indexed geometry flat with position, normal and uv", () => {
    const geometry = prepare(new BoxGeometry(1, 1, 1));
    expect(geometry.index).toBeNull();
    expect(Object.keys(geometry.attributes).sort()).toEqual(["normal", "position", "uv"]);
    expect(geometry.getAttribute("position").count).toBe(36);
  });

  it("paint adds a linear colour attribute", () => {
    const geometry = paint(prepare(new BoxGeometry(1, 1, 1)), "#ffffff");
    const color = geometry.getAttribute("color");
    expect(color.count).toBe(36);
    expect([color.getX(0), color.getY(0), color.getZ(0)]).toEqual([1, 1, 1]);
  });

  it("paintBy colours from the position", () => {
    const geometry = paintBy(prepare(new BoxGeometry(1, 2, 1)), (p, out) => {
      out.setRGB(p.y > 0 ? 1 : 0, 0, 0);
    });
    const color = geometry.getAttribute("color");
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) {
      expect(color.getX(i)).toBe(position.getY(i) > 0 ? 1 : 0);
    }
  });

  it("boxGeometry can leave out faces", () => {
    const size = { x: 1, y: 1, z: 1 };
    expect(boxGeometry(size).getAttribute("position").count).toBe(36);
    const trimmed = boxGeometry(size, ["nz", "ny"]);
    expect(trimmed.getAttribute("position").count).toBe(24);
    // No remaining triangle looks along -z or -y.
    const normal = trimmed.getAttribute("normal");
    for (let i = 0; i < normal.count; i += 1) {
      expect(normal.getZ(i)).toBeGreaterThanOrEqual(0);
      expect(normal.getY(i)).toBeGreaterThanOrEqual(0);
    }
    expect(Object.keys(trimmed.attributes).sort()).toEqual(["normal", "position", "uv"]);
  });
});

describe("UV projection", () => {
  it("box projection: UV = position / tile along the dominant axis", () => {
    const geometry = place(prepare(new BoxGeometry(2, 2, 2)), { position: { x: 4, y: 0, z: 8 } });
    applyWorldUV(geometry, TILE, 2);
    const position = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    for (let tri = 0; tri < position.count / 3; tri += 1) {
      const n = triangleNormal(geometry, tri);
      for (let k = 0; k < 3; k += 1) {
        const i = tri * 3 + k;
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        const expected =
          Math.abs(n.y) > 0.5
            ? [x / TILE, (z * 2) / TILE]
            : Math.abs(n.x) > 0.5
              ? [z / TILE, (y * 2) / TILE]
              : [x / TILE, (y * 2) / TILE];
        expect(uv.getX(i)).toBeCloseTo(expected[0] ?? NaN);
        expect(uv.getY(i)).toBeCloseTo(expected[1] ?? NaN);
      }
    }
  });

  it("rejects indexed geometry", () => {
    expect(() => applyWorldUV(new BoxGeometry(), TILE)).toThrow(/non-indexed/);
  });

  it("planar projection follows the given axes", () => {
    const geometry = prepare(new BoxGeometry(1, 1, 1));
    applyPlanarUV(geometry, TILE, { x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 0 });
    const position = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < position.count; i += 1) {
      expect(uv.getX(i)).toBeCloseTo(position.getZ(i) / TILE);
      expect(uv.getY(i)).toBeCloseTo(position.getX(i) / TILE);
    }
  });
});

describe("mergeOrThrow / MeshBatch", () => {
  it("merges parts that carry the same attributes", () => {
    const merged = mergeOrThrow([ready(new BoxGeometry(1, 1, 1)), ready(new BoxGeometry(2, 2, 2))]);
    expect(merged.getAttribute("position").count).toBe(72);
    expect(Object.keys(merged.attributes).sort()).toEqual([...PART_ATTRIBUTES].sort());
  });

  it("throws on an empty list, a missing attribute or an indexed part", () => {
    expect(() => mergeOrThrow([])).toThrow(/no parts/);
    expect(() => mergeOrThrow([prepare(new BoxGeometry())])).toThrow(/"color"/);
    expect(() => mergeOrThrow([new BoxGeometry()])).toThrow(/indexed/);
  });

  it("a batch becomes one named mesh", () => {
    const material = new MeshBasicMaterial();
    const mesh = new MeshBatch()
      .add(ready(new BoxGeometry(1, 1, 1)))
      .add(ready(new BoxGeometry(1, 1, 1)), new Matrix4().makeTranslation(5, 0, 0))
      .toMesh("parts", material, { cast: true });
    expect(mesh.name).toBe("parts");
    expect(mesh.castShadow).toBe(true);
    expect(mesh.receiveShadow).toBe(false);
    expect(mesh.geometry.getAttribute("position").count).toBe(72);
    expect(mesh.geometry.boundingBox?.max.x).toBeCloseTo(5.5);
  });
});

describe("solids and winding", () => {
  it("trianglesGeometry winds towards the requested side", () => {
    const tri: [
      { x: number; y: number; z: number },
      { x: number; y: number; z: number },
      { x: number; y: number; z: number },
    ] = [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
    ];
    const away = trianglesGeometry([tri], { x: 0, y: 0, z: -1 }, "away");
    expect(triangleNormal(away, 0).z).toBeGreaterThan(0);
    expect(away.getAttribute("normal").getZ(0)).toBeGreaterThan(0);
    const towards = trianglesGeometry([tri], { x: 0, y: 0, z: -1 }, "towards");
    expect(triangleNormal(towards, 0).z).toBeLessThan(0);
  });

  it("convexSolid faces point outwards whatever the corner order", () => {
    const corners = [
      { x: -1, y: 0, z: -1 },
      { x: 1, y: 0, z: -1 },
      { x: 1, y: 0, z: 1 },
      { x: -1, y: 0, z: 1 },
    ];
    const apex = { x: 0, y: 2, z: 0 };
    const [a, b, c, d] = corners as [
      (typeof corners)[number],
      (typeof corners)[number],
      (typeof corners)[number],
      (typeof corners)[number],
    ];
    const axis = { x: 1, y: 0, z: 0 };
    const geometry = convexSolid(
      [
        { points: [a, d, c, b], uAxis: axis, vAxis: axis },
        { points: [a, b, apex], uAxis: axis, vAxis: axis },
        { points: [b, c, apex], uAxis: axis, vAxis: axis },
        { points: [d, a, apex], uAxis: axis, vAxis: axis },
        { points: [c, d, apex], uAxis: axis, vAxis: axis },
      ],
      TILE,
    );
    const centre = new Vector3(0, 0.5, 0);
    const position = geometry.getAttribute("position");
    for (let tri = 0; tri < position.count / 3; tri += 1) {
      const centroid = new Vector3();
      for (let k = 0; k < 3; k += 1) {
        centroid.add(new Vector3().fromBufferAttribute(position, tri * 3 + k));
      }
      centroid.divideScalar(3).sub(centre);
      expect(triangleNormal(geometry, tri).dot(centroid)).toBeGreaterThan(0);
    }
  });

  it("flipWinding reverses faces and normals", () => {
    const geometry = prepare(new BoxGeometry(1, 1, 1));
    const before = triangleNormal(geometry, 0).clone();
    const normalBefore = geometry.getAttribute("normal").getX(0);
    flipWinding(geometry);
    expect(triangleNormal(geometry, 0).dot(before)).toBeCloseTo(-1);
    expect(geometry.getAttribute("normal").getX(0)).toBeCloseTo(-normalBefore);
  });

  it("jitterVertices moves vertices that share a position together (no cracks)", () => {
    const geometry = icosphereGeometry(1, 1);
    const unique = (g: BufferGeometry) => {
      const p = g.getAttribute("position");
      return new Set(
        Array.from(
          { length: p.count },
          (_, i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`,
        ),
      ).size;
    };
    const before = unique(geometry);
    jitterVertices(geometry, 0.2, mulberry32(3));
    expect(unique(geometry)).toBe(before);
  });

  it("coneGeometry stands on y = 0", () => {
    const geometry = coneGeometry(1, 2, 6);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.y).toBeCloseTo(0);
    expect(geometry.boundingBox?.max.y).toBeCloseTo(2);
  });
});

describe("instantiate", () => {
  function prototype(): Group {
    const group = new Group();
    group.add(
      new Mesh(ready(new BoxGeometry(1, 1, 1)), new MeshBasicMaterial()),
      new Mesh(ready(new BoxGeometry(2, 2, 2)), new MeshBasicMaterial()),
    );
    group.children.forEach((child, i) => (child.name = i === 0 ? "a" : "b"));
    return group;
  }

  it("makes one InstancedMesh per child mesh with the given transforms", () => {
    const transforms = [
      instanceMatrix({ x: 10, y: 0, z: 0 }),
      instanceMatrix({ x: 0, y: 0, z: 20 }, 90, 2),
    ];
    const result = instantiate(prototype(), transforms, { name: "things" });
    expect(result.name).toBe("things");
    expect(result.children).toHaveLength(2);
    for (const child of result.children) {
      expect(child).toBeInstanceOf(InstancedMesh);
      const instanced = child as InstancedMesh;
      expect(instanced.count).toBe(2);
      expect(instanced.boundingSphere).not.toBeNull();
    }
    const first = result.children[0] as InstancedMesh;
    const matrix = new Matrix4();
    first.getMatrixAt(1, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).toArray()).toEqual([0, 0, 20]);
    expect(new Vector3().setFromMatrixScale(matrix).x).toBeCloseTo(2);
  });

  it("applies per-mesh tints and handles an empty list", () => {
    const result = instantiate(prototype(), [instanceMatrix({ x: 0, y: 0, z: 0 })], {
      tints: { a: ["#ff0000"] },
    });
    const [a, b] = result.children as [InstancedMesh, InstancedMesh];
    expect(a.instanceColor).not.toBeNull();
    expect(b.instanceColor).toBeNull();
    expect(instantiate(prototype(), []).children).toHaveLength(0);
  });

  it("refuses material arrays", () => {
    const group = new Group();
    group.add(
      new Mesh(ready(new BoxGeometry()), [new MeshBasicMaterial(), new MeshBasicMaterial()]),
    );
    expect(() => instantiate(group, [instanceMatrix({ x: 0, y: 0, z: 0 })])).toThrow(/material/);
  });
});

describe("disposeObject3D", () => {
  it("disposes geometries and materials once, and keeps what is in skip", () => {
    const shared = new MeshBasicMaterial();
    const own = new MeshBasicMaterial();
    const geometry = new BoxGeometry();
    const root = new Group();
    root.add(new Mesh(geometry, shared), new Mesh(geometry, own));
    const geometrySpy = vi.spyOn(geometry, "dispose");
    const sharedSpy = vi.spyOn(shared, "dispose");
    const ownSpy = vi.spyOn(own, "dispose");

    disposeObject3D(root, new Set([shared]));
    expect(geometrySpy).toHaveBeenCalledTimes(1);
    expect(ownSpy).toHaveBeenCalledTimes(1);
    expect(sharedSpy).not.toHaveBeenCalled();
  });

  it("frees instanced meshes too", () => {
    const material = new MeshBasicMaterial();
    const instanced = new InstancedMesh(new BoxGeometry(), material, 1);
    const spy = vi.fn();
    instanced.addEventListener("dispose", spy);
    disposeObject3D(instanced);
    expect(spy).toHaveBeenCalled();
  });
});
