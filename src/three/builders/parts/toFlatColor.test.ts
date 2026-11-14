import { Color, Texture } from "three";
import { describe, expect, it } from "vitest";

import { MATERIAL_GAIN } from "@/config/builders";
import { TEXTURES } from "@/config/materials";

import { boxGeometry } from "@/three/geometry/shapes";
import { paint, prepare } from "@/three/geometry/attributes";
import { createFlatMaterialSet, createMaterialSet } from "@/three/materials/createMaterialSet";

import { flatColorTint, toFlatColor } from "./toFlatColor";

const SAMPLE = "#808080";
const EPSILON = 1e-6;

function paintedBox() {
  return paint(prepare(boxGeometry({ x: 1, y: 1, z: 1 }, [])), SAMPLE);
}

describe("flatColorTint", () => {
  it("is the gain alone on an untextured set", () => {
    const tint = flatColorTint(createFlatMaterialSet(), "timber");
    expect(tint.r).toBeCloseTo(MATERIAL_GAIN.timber, 6);
    expect(tint.g).toBeCloseTo(MATERIAL_GAIN.timber, 6);
    expect(tint.b).toBeCloseTo(MATERIAL_GAIN.timber, 6);
  });

  it("is the gain times the mean texture colour on a textured set", () => {
    const mats = createMaterialSet({ planks: { color: new Texture() } });
    const mean = new Color(TEXTURES.planks.meanColor);
    const tint = flatColorTint(mats, "timber");
    expect(tint.r).toBeCloseTo(MATERIAL_GAIN.timber * mean.r, 6);
    expect(tint.g).toBeCloseTo(MATERIAL_GAIN.timber * mean.g, 6);
    expect(tint.b).toBeCloseTo(MATERIAL_GAIN.timber * mean.b, 6);
  });
});

describe("toFlatColor", () => {
  it("multiplies every vertex colour by the tint and returns the same geometry", () => {
    const mats = createMaterialSet({ plaster: { color: new Texture() } });
    const tint = flatColorTint(mats, "plaster");
    const base = new Color(SAMPLE);
    const geometry = paintedBox();
    expect(toFlatColor(geometry, "plaster", mats)).toBe(geometry);
    const color = geometry.getAttribute("color");
    for (let i = 0; i < color.count; i += 1) {
      expect(Math.abs(color.getX(i) - base.r * tint.r)).toBeLessThan(EPSILON);
      expect(Math.abs(color.getY(i) - base.g * tint.g)).toBeLessThan(EPSILON);
      expect(Math.abs(color.getZ(i) - base.b * tint.b)).toBeLessThan(EPSILON);
    }
  });

  it("leaves a gain-1 surface of an untextured set unchanged", () => {
    const base = new Color(SAMPLE);
    const geometry = toFlatColor(paintedBox(), "plaster", createFlatMaterialSet());
    const color = geometry.getAttribute("color");
    expect(Math.abs(color.getX(0) - base.r)).toBeLessThan(EPSILON);
  });
});
