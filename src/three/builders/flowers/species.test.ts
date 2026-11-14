import { Color, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import {
  FLOWER_SPECIES,
  FLOWER_SPECIES_IDS,
  FLOWER_STYLE,
  type FlowerSpeciesId,
} from "@/config/flowers";

import { PART_ATTRIBUTES } from "@/three/geometry/attributes";
import { mulberry32 } from "@/three/geometry/rng";

import type { FlowerClump } from "./parts";
import { SPECIES_BUILDERS, speciesPalette } from "./species";

const SEEDS = [1, 7, 42, 1234];
/** How far below y = 0 a part may reach: the foot of a leaning prism stem dips by its radius. */
const GROUND_TOLERANCE = 5e-3;
const COLOR_TOLERANCE = 1e-3;

const triangles = (geometry: BufferGeometry) => geometry.getAttribute("position").count / 3;

function parts(clump: FlowerClump): BufferGeometry[] {
  return [...clump.leaves, ...clump.blooms, ...clump.shrub];
}

function build(id: FlowerSpeciesId, seed: number): FlowerClump {
  const palette = speciesPalette(id);
  return SPECIES_BUILDERS[id](mulberry32(seed), palette[seed % palette.length] ?? "#ffffff");
}

/** The colours a part may carry: the species' palette, its heart and its stems and leaves. */
function allowedColors(id: FlowerSpeciesId): Color[] {
  const spec = FLOWER_SPECIES[id];
  const hex: string[] = [...spec.palette];
  if ("heart" in spec) hex.push(spec.heart);
  if ("shrub" in spec) hex.push(spec.shrub.color);
  if ("blades" in spec) hex.push(spec.blades.color);
  hex.push(FLOWER_STYLE.stemColor);
  return hex.map((value) => new Color(value));
}

/** Is the colour some allowed colour times a brightness in (0, 1]? */
function isShadeOf(red: number, green: number, blue: number, allowed: readonly Color[]): boolean {
  return allowed.some((color) => {
    const factor = Math.max(red, green, blue) / Math.max(color.r, color.g, color.b);
    return (
      factor <= 1 + COLOR_TOLERANCE &&
      Math.abs(red - color.r * factor) < COLOR_TOLERANCE &&
      Math.abs(green - color.g * factor) < COLOR_TOLERANCE &&
      Math.abs(blue - color.b * factor) < COLOR_TOLERANCE
    );
  });
}

describe.each(FLOWER_SPECIES_IDS)("the %s clump", (id) => {
  it("is mergeable geometry that stands on y = 0", () => {
    for (const seed of SEEDS) {
      const clump = build(id, seed);
      expect(clump.leaves.length + clump.blooms.length + clump.shrub.length).toBeGreaterThan(0);
      for (const part of parts(clump)) {
        expect(part.index).toBeNull();
        for (const name of PART_ATTRIBUTES) expect(part.hasAttribute(name)).toBe(true);
        part.computeBoundingBox();
        expect(part.boundingBox?.min.y ?? -1).toBeGreaterThanOrEqual(-GROUND_TOLERANCE);
        const positions = part.getAttribute("position").array;
        expect(Array.from(positions).every(Number.isFinite)).toBe(true);
      }
    }
  });

  it("stays within its triangle cap", () => {
    for (const seed of SEEDS) {
      const total = parts(build(id, seed)).reduce((sum, part) => sum + triangles(part), 0);
      expect(total, `seed ${seed}`).toBeLessThanOrEqual(FLOWER_SPECIES[id].maxTriangles);
      expect(total, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it("takes its colours from the palette (shaded), its heart, its stems and leaves", () => {
    const allowed = allowedColors(id);
    for (const part of parts(build(id, SEEDS[0] ?? 1))) {
      const color = part.getAttribute("color");
      for (let i = 0; i < color.count; i += 1) {
        expect(isShadeOf(color.getX(i), color.getY(i), color.getZ(i), allowed), `vertex ${i}`).toBe(
          true,
        );
      }
    }
  });

  it("gives the same geometry for the same seed, another for another", () => {
    const flatten = (clump: FlowerClump) =>
      parts(clump).flatMap((part) => Array.from(part.getAttribute("position").array));
    expect(flatten(build(id, 5))).toEqual(flatten(build(id, 5)));
    expect(flatten(build(id, 5))).not.toEqual(flatten(build(id, 6)));
  });
});

describe("the species set", () => {
  it("has a builder, a palette and a cap for every species", () => {
    for (const id of FLOWER_SPECIES_IDS) {
      expect(SPECIES_BUILDERS[id]).toBeTypeOf("function");
      expect(speciesPalette(id).length).toBeGreaterThan(0);
      expect(FLOWER_SPECIES[id].maxTriangles).toBeGreaterThan(0);
    }
  });
});
