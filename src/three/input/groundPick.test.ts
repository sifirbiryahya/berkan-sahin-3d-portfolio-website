import { describe, expect, it } from "vitest";

import { intersectGroundPlane, pointerToNdc } from "./groundPick";

describe("intersectGroundPlane", () => {
  it("meets the ground straight below a ray that points straight down", () => {
    expect(intersectGroundPlane({ x: 3, y: 10, z: -2 }, { x: 0, y: -1, z: 0 }, 0)).toEqual({
      x: 3,
      z: -2,
    });
  });

  it("follows the ray's slope: 45 degrees down towards -z lands as far away as the height", () => {
    const point = intersectGroundPlane({ x: 0, y: 8, z: 20 }, { x: 0, y: -1, z: -1 }, 0);
    expect(point?.x).toBeCloseTo(0);
    expect(point?.z).toBeCloseTo(12);
  });

  it("works for a plane above or below the origin's height", () => {
    const point = intersectGroundPlane({ x: 0, y: 2, z: 0 }, { x: 1, y: -1, z: 0 }, -3);
    expect(point?.x).toBeCloseTo(5);
  });

  it("rejects a hit farther away than the maximum distance along the ray", () => {
    const origin = { x: 0, y: 1, z: 0 };
    const grazing = { x: 0, y: -0.01, z: -1 };
    expect(intersectGroundPlane(origin, grazing, 0)?.z).toBeCloseTo(-100);
    expect(intersectGroundPlane(origin, grazing, 0, 50)).toBeNull();
    expect(intersectGroundPlane(origin, grazing, 0, 150)).not.toBeNull();
  });

  it("misses when the ray looks level, upward, or the plane is behind it", () => {
    expect(intersectGroundPlane({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: -1 }, 0)).toBeNull();
    expect(intersectGroundPlane({ x: 0, y: 5, z: 0 }, { x: 0, y: 0.5, z: -1 }, 0)).toBeNull();
    expect(intersectGroundPlane({ x: 0, y: -5, z: 0 }, { x: 0, y: -1, z: -1 }, 0)).toBeNull();
  });
});

describe("pointerToNdc", () => {
  const rect = { left: 100, top: 50, width: 800, height: 400 };

  it("maps the corners and the centre of the box, with y pointing up", () => {
    expect(pointerToNdc(100, 50, rect)).toEqual({ x: -1, y: 1 });
    expect(pointerToNdc(900, 450, rect)).toEqual({ x: 1, y: -1 });
    expect(pointerToNdc(500, 250, rect)).toEqual({ x: 0, y: -0 });
  });

  it("gives nothing for a box without size", () => {
    expect(pointerToNdc(5, 5, { left: 0, top: 0, width: 0, height: 10 })).toBeNull();
    expect(pointerToNdc(5, 5, { left: 0, top: 0, width: 10, height: 0 })).toBeNull();
  });
});
