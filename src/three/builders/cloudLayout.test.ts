import { describe, expect, it } from "vitest";

import { QUALITY, QUALITY_TIERS } from "@/config/quality";
import { CLOUDS } from "@/config/sky";
import { degToRad } from "@/lib/geometry";

import { cloudLayout } from "./cloudLayout";

const SUN_ANGLE = 50;
/** Triangles of one icosphere puff at the configured detail (20 faces, each cut into (detail + 1)^2). */
const PUFF_TRIANGLES = 20 * (CLOUDS.detail + 1) ** 2;
const CLOUD_TRIANGLE_CAP = 12000;
const options = { sunAngleDeg: SUN_ANGLE };

describe("cloudLayout", () => {
  it("is deterministic for a seed and changes with it", () => {
    expect(cloudLayout(9, options)).toEqual(cloudLayout(9, options));
    expect(cloudLayout(9, { ...options, seed: 99 })).not.toEqual(cloudLayout(9, options));
  });

  it("returns the requested number of clouds, none for zero or less", () => {
    for (const count of [1, 5, 12]) expect(cloudLayout(count, options)).toHaveLength(count);
    expect(cloudLayout(0, options)).toEqual([]);
    expect(cloudLayout(-3, options)).toEqual([]);
  });

  const clouds = cloudLayout(QUALITY.high.cloudCount, options);

  it("places every cloud on the ring, inside the arc, at the configured height and size", () => {
    for (const cloud of clouds) {
      const distance = Math.hypot(cloud.x, cloud.z);
      expect(distance).toBeGreaterThanOrEqual(CLOUDS.radius.min - 1e-6);
      expect(distance).toBeLessThanOrEqual(CLOUDS.radius.max + 1e-6);
      const angle = (Math.atan2(-cloud.z, cloud.x) * 180) / Math.PI;
      expect(angle).toBeGreaterThanOrEqual(CLOUDS.arc.startDeg - 1e-6);
      expect(angle).toBeLessThanOrEqual(CLOUDS.arc.endDeg + 1e-6);
      const elevation = (Math.atan2(cloud.y, distance) * 180) / Math.PI;
      expect(elevation).toBeGreaterThanOrEqual(CLOUDS.elevationDeg.min - 1e-6);
      expect(elevation).toBeLessThanOrEqual(CLOUDS.elevationDeg.max + 1e-6);
      expect(cloud.width).toBeGreaterThanOrEqual(CLOUDS.width.min);
      expect(cloud.width).toBeLessThanOrEqual(CLOUDS.width.max);
    }
  });

  it("keeps the puffs inside the cluster, with a positive radius, above the flat bottom", () => {
    for (const cloud of clouds) {
      expect(cloud.puffs.length).toBeGreaterThanOrEqual(CLOUDS.puffs.min);
      expect(cloud.puffs.length).toBeLessThanOrEqual(CLOUDS.puffs.max);
      for (const puff of cloud.puffs) {
        expect(puff.radius).toBeGreaterThan(0);
        expect(puff.y).toBeGreaterThan(0);
        expect(Math.abs(puff.x)).toBeLessThanOrEqual(cloud.width / 2 + puff.radius);
      }
    }
  });

  it("turns each cloud so that its width runs along the ring", () => {
    for (const cloud of clouds) {
      const radial = Math.atan2(-cloud.z, cloud.x);
      // The cloud's x axis after the turn is (cos yaw, -sin yaw) and the direction from the plaza is
      // (cos radial, -sin radial): their dot product is cos(yaw - radial), zero when perpendicular.
      const along = Math.cos(cloud.yaw - radial);
      expect(Math.abs(along)).toBeLessThan(1e-9);
    }
  });

  it("gathers the sun share of the clouds around the sun, none of them on the disc", () => {
    const sunAngle = degToRad(SUN_ANGLE);
    const gathered = clouds.slice(0, Math.round(clouds.length * CLOUDS.sunShare));
    for (const cloud of gathered) {
      const angle = Math.atan2(-cloud.z, cloud.x);
      const halfWidth = Math.atan2(cloud.width / 2, Math.hypot(cloud.x, cloud.z));
      const offset = Math.abs(angle - sunAngle);
      expect(offset - halfWidth).toBeGreaterThanOrEqual(degToRad(CLOUDS.sunGapDeg) - 1e-6);
      expect(offset - halfWidth).toBeLessThanOrEqual(
        degToRad(CLOUDS.sunSpreadDeg + CLOUDS.sunGapDeg) + 1e-6,
      );
    }
  });

  it("stays inside the triangle budget for every quality tier", () => {
    for (const tier of QUALITY_TIERS) {
      const layout = cloudLayout(QUALITY[tier].cloudCount, options);
      const triangles = layout.reduce((sum, cloud) => sum + cloud.puffs.length * PUFF_TRIANGLES, 0);
      expect(triangles).toBeLessThanOrEqual(CLOUD_TRIANGLE_CAP);
    }
  });
});
