import { MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";

import { MeshBatch } from "./batch";
import { boxGeometry } from "./shapes";
import { paint } from "./attributes";

const SIZE = { x: 1, y: 1, z: 1 };

describe("MeshBatch", () => {
  it("is empty after it made its mesh (the parts are let go)", () => {
    const batch = new MeshBatch();
    batch.add(paint(boxGeometry(SIZE), "#ffffff")).add(paint(boxGeometry(SIZE), "#000000"));
    expect(batch.isEmpty).toBe(false);
    const mesh = batch.toMesh("batch", new MeshBasicMaterial());
    expect(batch.isEmpty).toBe(true);
    expect(mesh.geometry.getAttribute("position").count).toBeGreaterThan(0);
    mesh.geometry.dispose();
  });
});
