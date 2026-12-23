import { describe, expect, it } from "vitest";

import { RIDES, RIDE_SIM } from "@/config/lunapark/rides";
import { SHIP, SHIP_PLATFORM } from "@/config/lunapark/ship";

import { walkwayLengthM, walkwaySpot, type WalkwaySpot } from "./walkway";

const spec = RIDES.ship;
const at = (walkedM: number, down = false): WalkwaySpot =>
  walkwaySpot(spec, walkedM, down, { x: 0, y: 0, z: 0, yaw: 0, done: false });

describe("the stairs of the ship (stage 18)", () => {
  const length = walkwayLengthM(spec);

  it("lead from the boarding point on the ground to the platform beside the bench", () => {
    expect(at(0)).toMatchObject({ x: spec.boarding.x, y: 0, z: spec.boarding.z, done: false });
    const top = at(length);
    expect(top.done).toBe(true);
    expect(top.y).toBe(SHIP.platform.height);
    expect(top.x).toBeGreaterThan(SHIP_PLATFORM.minX);
    expect(top.x).toBeLessThan(SHIP_PLATFORM.maxX);
  });

  it("climb without a jump: no step is higher than the stairs' slope allows", () => {
    const { height, stairs } = SHIP.platform;
    const stepM = 0.05;
    for (let walked = 0; walked < length; walked += stepM) {
      const rise = at(walked + stepM).y - at(walked).y;
      expect(rise).toBeGreaterThanOrEqual(0);
      expect(rise).toBeLessThanOrEqual((height / stairs.lengthM) * stepM + 1e-9);
    }
  });

  it("face the way the walker goes: west up to the ship, east back down", () => {
    expect(at(1).yaw).toBeCloseTo(-Math.PI / 2, 6);
    expect(at(1, true).yaw).toBeCloseTo(Math.PI / 2, 6);
  });

  it("end at the boarding point on the way down", () => {
    expect(at(0.5, true).done).toBe(false);
    expect(at(-0.1, true)).toMatchObject({ x: spec.boarding.x, y: 0, done: true });
  });

  it("take a few seconds, not half a minute", () => {
    expect(length / RIDE_SIM.walkMps).toBeLessThan(6);
  });
});
