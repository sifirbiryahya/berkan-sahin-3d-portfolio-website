import { describe, expect, it } from "vitest";

import { degToRad, groundDistance, pointAhead, radToDeg, yawFacing } from "./geometry";

const origin = { x: 2, y: 1, z: -3 };

describe("pointAhead", () => {
  it("yaw 0 faces +z", () => {
    const p = pointAhead(origin, 0, 5);
    expect(p.x).toBeCloseTo(2);
    expect(p.z).toBeCloseTo(2);
    expect(p.y).toBe(1);
  });

  it("yaw 90 faces +x, yaw -90 faces -x, yaw 180 faces -z", () => {
    expect(pointAhead(origin, 90, 4).x).toBeCloseTo(6);
    expect(pointAhead(origin, -90, 4).x).toBeCloseTo(-2);
    expect(pointAhead(origin, 180, 4).z).toBeCloseTo(-7);
  });

  it("moves exactly the requested distance", () => {
    expect(groundDistance(origin, pointAhead(origin, 37, 6.5))).toBeCloseTo(6.5);
  });

  it("does not change the height", () => {
    expect(pointAhead(origin, 123, 9).y).toBe(origin.y);
  });
});

describe("yawFacing", () => {
  it("is the inverse of pointAhead", () => {
    for (const yaw of [-170, -121, -65, 0, 33, 65, 90, 179]) {
      const target = pointAhead(origin, yaw, 10);
      expect(yawFacing(origin, target)).toBeCloseTo(yaw, 6);
    }
  });
});

describe("degToRad", () => {
  it("converts", () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI);
  });
});

describe("radToDeg", () => {
  it("converts and is the inverse of degToRad", () => {
    expect(radToDeg(Math.PI)).toBeCloseTo(180);
    expect(radToDeg(-Math.PI / 2)).toBeCloseTo(-90);
    for (const degrees of [-170, -45, 0, 12.5, 90, 179]) {
      expect(radToDeg(degToRad(degrees))).toBeCloseTo(degrees, 9);
    }
  });
});
