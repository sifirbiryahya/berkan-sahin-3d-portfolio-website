import { Mesh } from "three";
import { describe, expect, it } from "vitest";

import { QUALITY, QUALITY_TIERS } from "@/config/quality";
import { CLOUDS } from "@/config/sky";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { createClouds } from "./createClouds";
import { countStats } from "./stats";
import { positionHash } from "./testing";

const mats = createFlatMaterialSet();
const SUN_ANGLE = 50;
const CLOUD_TRIANGLE_CAP = 12000;

describe("createClouds", () => {
  for (const tier of QUALITY_TIERS) {
    describe(`tier ${tier}`, () => {
      const mesh = createClouds(QUALITY[tier].cloudCount, mats, SUN_ANGLE);

      it("is one mesh (one draw call) on the shared cloud material, casting no shadow", () => {
        expect(mesh).toBeInstanceOf(Mesh);
        expect(mesh.name).toBe("clouds");
        expect(mesh.material).toBe(mats.cloud);
        expect(mesh.castShadow).toBe(false);
        expect(mesh.receiveShadow).toBe(false);
        expect(countStats(mesh).meshes).toBe(1);
      });

      it("stays within the triangle budget", () => {
        const { triangles } = countStats(mesh);
        expect(triangles).toBeGreaterThan(0);
        expect(triangles).toBeLessThanOrEqual(CLOUD_TRIANGLE_CAP);
      });
    });
  }

  it("has more clouds (so more triangles) on the better tiers", () => {
    const triangles = (count: number) => countStats(createClouds(count, mats, SUN_ANGLE)).triangles;
    expect(triangles(QUALITY.high.cloudCount)).toBeGreaterThan(triangles(QUALITY.low.cloudCount));
  });

  it("is deterministic", () => {
    expect(positionHash(createClouds(9, mats, SUN_ANGLE))).toBe(
      positionHash(createClouds(9, mats, SUN_ANGLE)),
    );
  });

  it("paints a warm grey-gold underside and a whiter top, with finite colours", () => {
    // One cloud only turns about y and moves, so the lowest vertex is on its flat bottom and the
    // highest on its top.
    const mesh = createClouds(1, mats, SUN_ANGLE);
    const position = mesh.geometry.getAttribute("position");
    const color = mesh.geometry.getAttribute("color");
    let low = 0;
    let high = 0;
    for (let i = 0; i < color.count; i += 1) {
      for (const channel of [color.getX(i), color.getY(i), color.getZ(i)]) {
        expect(Number.isFinite(channel)).toBe(true);
      }
      if (position.getY(i) < position.getY(low)) low = i;
      if (position.getY(i) > position.getY(high)) high = i;
    }
    expect(position.getY(high)).toBeGreaterThan(position.getY(low));
    // Warm underneath (red well above blue), whiter on top.
    expect(color.getX(low)).toBeGreaterThan(color.getZ(low) * 1.1);
    expect(color.getZ(high)).toBeGreaterThan(color.getZ(low));
  });

  it("uses a fogged material brightened by the configured gain", () => {
    expect(mats.cloud.color.r).toBeCloseTo(CLOUDS.gain);
    expect(mats.cloud.fog).toBe(true);
  });
});
