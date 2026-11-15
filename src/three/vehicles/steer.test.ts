import { describe, expect, it } from "vitest";

import { createSquareKeys } from "../input/squareKeys";
import {
  clearControl,
  controlFromKeys,
  createVehicleControl,
  isSteering,
  steerInput,
} from "./steer";
import { createVehicleInput } from "./vehicleSim";

/** The heading of the screen's "up" key as the camera at azimuth 0 gives it: north, -z. */
const NORTH_YAW = Math.PI;
const DIAGONAL = Math.SQRT1_2;

describe("steering with the keys", () => {
  it("heads away from the camera for up, towards it for down, and to the screen's sides for left and right", () => {
    const control = createVehicleControl();
    const out = createVehicleInput();
    const cases = [
      { forward: 1, strafe: 0, x: 0, z: -1 },
      { forward: -1, strafe: 0, x: 0, z: 1 },
      { forward: 0, strafe: 1, x: 1, z: 0 },
      { forward: 0, strafe: -1, x: -1, z: 0 },
    ];
    for (const { forward, strafe, x, z } of cases) {
      control.forward = forward;
      control.strafe = strafe;
      steerInput(control, NORTH_YAW, out);
      expect(out.headingX).toBeCloseTo(x, 9);
      expect(out.headingZ).toBeCloseTo(z, 9);
      expect(out.throttle).toBe(1);
    }
  });

  it("points a diagonal at the same length as a straight line", () => {
    const control = { forward: 1, strafe: 1, boost: true };
    const out = createVehicleInput();
    steerInput(control, NORTH_YAW, out);
    expect(Math.hypot(out.headingX, out.headingZ)).toBeCloseTo(1, 9);
    expect(out.headingX).toBeCloseTo(DIAGONAL, 9);
    expect(out.boost).toBe(true);
  });

  it("asks for no throttle and no heading when nothing is held", () => {
    const out = { headingX: 3, headingZ: 3, throttle: 1, boost: true };
    steerInput(createVehicleControl(), NORTH_YAW, out);
    expect(out).toEqual({ headingX: 0, headingZ: 0, throttle: 0, boost: false });
  });

  it("copies the held keys (shift is the boost) and clears them", () => {
    const keys = createSquareKeys();
    keys.up = true;
    keys.left = true;
    keys.run = true;
    const control = controlFromKeys(keys, createVehicleControl());
    expect(control).toEqual({ forward: 1, strafe: -1, boost: true });
    expect(isSteering(control)).toBe(true);
    clearControl(control);
    expect(control).toEqual({ forward: 0, strafe: 0, boost: false });
    expect(isSteering(control)).toBe(false);
  });
});
