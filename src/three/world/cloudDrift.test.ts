import { describe, expect, it } from "vitest";

import { FOAM_SPOTS } from "@/config/scenery";
import { CLOUDS } from "@/config/sky";
import { degToRad } from "@/lib/geometry";

import { cloudDriftAngle } from "./cloudDrift";
import { seaFragment } from "./seaShader";
import { skySunArcAngleDeg, skySunDirection, sunDirection } from "./sunDirection";

describe("cloudDriftAngle", () => {
  it("starts at zero, so a frozen (reduced motion) sky is the layout itself", () => {
    expect(cloudDriftAngle(0)).toBe(0);
  });

  it("never swings further than the amplitude and repeats every period", () => {
    const limit = degToRad(CLOUDS.drift.amplitudeDeg);
    for (let t = 0; t < CLOUDS.drift.periodS * 2; t += 7) {
      expect(Math.abs(cloudDriftAngle(t))).toBeLessThanOrEqual(limit + 1e-12);
    }
    expect(cloudDriftAngle(CLOUDS.drift.periodS / 4)).toBeCloseTo(limit);
    expect(cloudDriftAngle(50)).toBeCloseTo(cloudDriftAngle(50 + CLOUDS.drift.periodS));
  });

  it("is slow: the sky moves a fraction of a degree per second", () => {
    const step = Math.abs(cloudDriftAngle(1) - cloudDriftAngle(0));
    expect(step).toBeLessThan(degToRad(0.5));
  });
});

describe("sun directions", () => {
  it("are unit vectors above the horizon; the drawn sun is in front of the camera", () => {
    for (const direction of [sunDirection(), skySunDirection()]) {
      expect(direction.length()).toBeCloseTo(1);
      expect(direction.y).toBeGreaterThan(0);
    }
    // The camera looks north (-z): the drawn sun is over the sea, the light comes from behind.
    expect(skySunDirection().z).toBeLessThan(0);
    expect(sunDirection().z).toBeGreaterThan(0);
  });

  it("gives the drawn sun's angle on the ground in the mountain arc's convention", () => {
    const angle = degToRad(skySunArcAngleDeg());
    const direction = skySunDirection();
    const flat = Math.hypot(direction.x, direction.z);
    expect(Math.cos(angle) * flat).toBeCloseTo(direction.x);
    expect(-Math.sin(angle) * flat).toBeCloseTo(direction.z);
  });
});

describe("sea shader", () => {
  it("declares one foam spot uniform per rock in the sea", () => {
    expect(seaFragment("full")).toContain(`uniform vec4 uSpots[${FOAM_SPOTS.length}]`);
    expect(FOAM_SPOTS.length).toBeGreaterThan(0);
    for (const spot of FOAM_SPOTS) expect(spot.radius).toBeGreaterThan(0);
  });
});
