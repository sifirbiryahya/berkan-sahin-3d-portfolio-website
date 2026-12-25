import { describe, expect, it } from "vitest";

import { ROOM_SCREEN } from "@/config/roomScreen";

import { beamGeometry, beamGlow } from "./beamGeometry";

const { beam } = ROOM_SCREEN;
const lens = { x: 0, y: 2.5, z: 2 };
const corners = [
  { x: -1, y: 1, z: -3 },
  { x: 1, y: 1, z: -3 },
  { x: 1, y: 2, z: -3 },
  { x: -1, y: 2, z: -3 },
];

describe("beamGlow", () => {
  it("is brightest in the middle of a side at the lens and fades towards the picture", () => {
    expect(beamGlow(0, 0.5)).toBeCloseTo(1);
    expect(beamGlow(1, 0.5)).toBeCloseTo(beam.endShare);
    let before = beamGlow(0, 0.5);
    for (let along = 0.1; along <= 1; along += 0.1) {
      const now = beamGlow(along, 0.5);
      expect(now).toBeLessThanOrEqual(before);
      before = now;
    }
  });

  it("fades to nothing at both edges of a side, the same from either edge", () => {
    for (const along of [0, 0.4, 1]) {
      expect(beamGlow(along, 0)).toBe(0);
      expect(beamGlow(along, 1)).toBe(0);
      expect(beamGlow(along, 0.2)).toBeCloseTo(beamGlow(along, 0.8));
      expect(beamGlow(along, 0.2)).toBeLessThan(beamGlow(along, 0.5));
    }
  });
});

describe("beamGeometry", () => {
  const { along, across } = beam.segments;
  const geometry = beamGeometry(lens, corners);
  const positions = geometry.getAttribute("position");
  const colors = geometry.getAttribute("color");
  const perSide = (along + 1) * (across + 1);

  it("cuts the four sides into a grid with a shade per vertex", () => {
    expect(positions.count).toBe(corners.length * perSide);
    expect(colors.count).toBe(positions.count);
    expect(geometry.getIndex()?.count).toBe(corners.length * along * across * 6);
  });

  it("starts every side at the lens and ends it on the picture's edge", () => {
    corners.forEach((corner, side) => {
      const first = side * perSide;
      const last = first + perSide - 1;
      expect([positions.getX(first), positions.getY(first), positions.getZ(first)]).toEqual([
        lens.x,
        lens.y,
        lens.z,
      ]);
      const next = corners[(side + 1) % corners.length] ?? corner;
      expect(positions.getX(last)).toBeCloseTo(next.x);
      expect(positions.getY(last)).toBeCloseTo(next.y);
      expect(positions.getZ(last)).toBeCloseTo(next.z);
    });
  });

  it("shades each vertex with the glow of its place on the side", () => {
    const row = across + 1;
    const middle = Math.round(across / 2);
    expect(colors.getX(middle)).toBeCloseTo(beamGlow(0, middle / across));
    expect(colors.getX(along * row + middle)).toBeCloseTo(beamGlow(1, middle / across));
    expect(colors.getX(along * row)).toBe(0);
  });
});
