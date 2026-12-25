import { Box3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import { FAIR_PLACES } from "@/config/lunapark/places";
import { FAIR_SIGNS } from "@/config/lunapark/signs";
import { degToRad } from "@/lib/geometry";

import { loadModelSetFromDisk } from "../../models/testing";
import { geometryTriangles } from "../stats";
import { createLunaparkBatches } from "./batches";
import { signColumns, signRows } from "./parts";
import { addFairSigns, faceFor, facesFor } from "./signs";

const models = await loadModelSetFromDisk();
/** The low tier's foliage scale (config/quality.ts). */
const LOW_SCALE = 0.5;
const meshOf = (batch: ReturnType<typeof createLunaparkBatches>["bulbs"]) =>
  batch.toMesh("m", undefined as never).geometry as BufferGeometry;

describe("addFairSigns", () => {
  it("belongs to a place, with boards that hold their text, on the low tier too", () => {
    for (const { place, faces } of FAIR_SIGNS) {
      expect(
        FAIR_PLACES.some(({ id }) => id === place),
        place,
      ).toBe(true);
      for (const face of faces) {
        for (const low of [false, true]) {
          const { sign, board } = faceFor(face, low ? LOW_SCALE : 1);
          if (!board) continue;
          const name = `${place} ${sign.text} ${low ? "low" : "full"}`;
          expect(board.width, name).toBeGreaterThan(signColumns(sign.text) * sign.dotSpacingM);
          expect(board.height, name).toBeGreaterThan(signRows(sign.text) * sign.dotSpacingM);
        }
      }
    }
  });

  it("names the food carts in Turkish", () => {
    const written = (id: string) =>
      FAIR_SIGNS.filter(({ place }) => place === id)
        .flatMap(({ faces }) => faces.map((face) => face.sign.text))
        .join(" ");
    expect(written("cart-popcorn")).toBe("PATLAMIŞ MISIR");
    expect(written("cart-coffee")).toBe("KAHVE");
    expect(written("cart-hotdog")).toBe("SOSİSLİ");
  });

  it("writes only the short word over the popcorn cart on the low tier", () => {
    const faces = FAIR_SIGNS.find(({ place }) => place === "cart-popcorn")?.faces ?? [];
    const texts = (foliageScale: number) =>
      facesFor(faces, foliageScale).map((face) => face.sign.text);
    expect(texts(1)).toEqual(["PATLAMIŞ", "MISIR"]);
    expect(texts(LOW_SCALE)).toEqual(["MISIR"]);
  });

  it("writes the tent's and the ticket booth's names larger on the low tier", () => {
    for (const id of ["tent", "ticket-booth"]) {
      const face = FAIR_SIGNS.find(({ place }) => place === id)?.faces[0];
      if (!face) throw new Error(`no sign on ${id}`);
      const full = faceFor(face, 1).sign.dotSpacingM;
      expect(faceFor(face, LOW_SCALE).sign.dotSpacingM, id).toBeGreaterThanOrEqual(full * 2);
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
