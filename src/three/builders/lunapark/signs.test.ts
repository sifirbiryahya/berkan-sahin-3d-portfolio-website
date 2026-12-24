import { Box3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import { FAIR_PLACES } from "@/config/lunapark/places";
import { FAIR_SIGNS } from "@/config/lunapark/signs";
import { degToRad } from "@/lib/geometry";

import { loadModelSetFromDisk } from "../../models/testing";
import { geometryTriangles } from "../stats";
import { createLunaparkBatches } from "./batches";
import { signColumns } from "./parts";
import { addFairSigns } from "./signs";

const models = await loadModelSetFromDisk();
const meshOf = (batch: ReturnType<typeof createLunaparkBatches>["bulbs"]) =>
  batch.toMesh("m", undefined as never).geometry as BufferGeometry;

describe("addFairSigns", () => {
  it("belongs to a place, with a board at least as wide as its text", () => {
    for (const { place, faces } of FAIR_SIGNS) {
      expect(
        FAIR_PLACES.some(({ id }) => id === place),
        place,
      ).toBe(true);
      for (const { sign, board } of faces) {
        const width = signColumns(sign.text) * sign.dotSpacingM;
        if (board) expect(board.width).toBeGreaterThan(width);
      }
    }
  });

  it("writes bulbs that stand with their model, turned as it is", () => {
    const batches = createLunaparkBatches();
    addFairSigns(batches, 1, models);
    const bulbs = meshOf(batches.bulbs);
    const box = new Box3().setFromBufferAttribute(bulbs.getAttribute("position") as never);
    const booth = FAIR_PLACES.find(({ id }) => id === "claw");
    const face = FAIR_SIGNS.find(({ place }) => place === "claw")?.faces[0];
    if (!booth || !face) throw new Error("no claw sign");
    const yaw = degToRad(booth.yawDeg);
    expect(box.max.y).toBeGreaterThan(face.at.y);
    // The claw machine looks south-west: its sign is in front of it, turned with it.
    const x = booth.x + Math.sin(yaw) * face.at.z;
    const z = booth.z + Math.cos(yaw) * face.at.z;
    const positions = bulbs.getAttribute("position");
    let near = Infinity;
    for (let i = 0; i < positions.count; i += 1) {
      near = Math.min(near, Math.hypot(positions.getX(i) - x, positions.getZ(i) - z));
    }
    expect(near).toBeLessThan(face.sign.dotSpacingM * 2);
  });

  it("costs the low tier fewer triangles than bulbs do", () => {
    const triangles = (foliageScale: number) => {
      const batches = createLunaparkBatches();
      addFairSigns(batches, foliageScale, models);
      return geometryTriangles(meshOf(batches.bulbs));
    };
    expect(triangles(0.5)).toBeLessThan(triangles(1) / 2);
  });

  it("writes nothing for a model that did not load: its stand-in has no words", () => {
    const batches = createLunaparkBatches();
    addFairSigns(batches, 1);
    expect(batches.bulbs.isEmpty).toBe(true);
  });
});
