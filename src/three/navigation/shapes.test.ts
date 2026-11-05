import { describe, expect, it } from "vitest";

import type { CircleObstacle, RectObstacle } from "@/config/world";

import { distanceToCircle, distanceToNearest, distanceToObstacle, distanceToRect } from "./shapes";

const circle: CircleObstacle = {
  kind: "circle",
  id: "c",
  center: { x: 2, y: 0, z: 3 },
  radius: 1.5,
};
const wall: RectObstacle = {
  kind: "rect",
  id: "r",
  center: { x: 0, y: 0, z: 0 },
  yawDeg: 0,
  width: 4,
  depth: 2,
};

describe("distanceToCircle", () => {
  it("is the distance to the edge, negative inside", () => {
    expect(distanceToCircle({ x: 2, z: 7 }, circle)).toBeCloseTo(2.5);
    expect(distanceToCircle({ x: 2, z: 3 }, circle)).toBeCloseTo(-1.5);
    expect(distanceToCircle({ x: 3.5, z: 3 }, circle)).toBeCloseTo(0);
  });
});

describe("distanceToRect", () => {
  it("measures to the nearest side or corner", () => {
    expect(distanceToRect({ x: 5, z: 0 }, wall)).toBeCloseTo(3); // beside the long side
    expect(distanceToRect({ x: 0, z: 4 }, wall)).toBeCloseTo(3); // beside the short side
    expect(distanceToRect({ x: 5, z: 5 }, wall)).toBeCloseTo(Math.hypot(3, 4)); // off a corner
  });

  it("is negative inside and zero on the outline", () => {
    expect(distanceToRect({ x: 0, z: 0 }, wall)).toBeCloseTo(-1);
    expect(distanceToRect({ x: 2, z: 0 }, wall)).toBeCloseTo(0);
  });

  it("turns with the yaw like a house does (yaw 90: the width runs along z)", () => {
    const turned: RectObstacle = { ...wall, yawDeg: 90 };
    expect(distanceToRect({ x: 0, z: 3.5 }, turned)).toBeCloseTo(1.5);
    expect(distanceToRect({ x: 3.5, z: 0 }, turned)).toBeCloseTo(2.5);
  });

  it("is symmetric for a quarter turn in either direction", () => {
    const left: RectObstacle = { ...wall, yawDeg: -90 };
    const right: RectObstacle = { ...wall, yawDeg: 90 };
    const probe = { x: 1.2, z: 4.4 };
    expect(distanceToRect(probe, left)).toBeCloseTo(distanceToRect(probe, right));
  });
});

describe("distanceToObstacle / distanceToNearest", () => {
  it("dispatches on the obstacle kind", () => {
    expect(distanceToObstacle({ x: 5, z: 0 }, wall)).toBeCloseTo(3);
    expect(distanceToObstacle({ x: 2, z: 7 }, circle)).toBeCloseTo(2.5);
  });

  it("returns the smallest distance, and Infinity for no obstacles", () => {
    expect(distanceToNearest({ x: 5, z: 0 }, [wall, circle])).toBeCloseTo(
      Math.min(3, distanceToCircle({ x: 5, z: 0 }, circle)),
    );
    expect(distanceToNearest({ x: 0, z: 0 }, [])).toBe(Infinity);
  });
});
