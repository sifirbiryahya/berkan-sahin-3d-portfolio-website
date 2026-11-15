import { describe, expect, it } from "vitest";

import { BOAT_SIM, BOAT_WAKE } from "@/config/pier/boat";

import {
  ageTrail,
  clearTrail,
  createTrail,
  pushTrail,
  ribbonIndices,
  writeRibbon,
  type RibbonStyle,
} from "./wakeTrail";

const CAPACITY = 6;
const SPACING = 1;
const LIFE = 2;
const STYLE: RibbonStyle = { lifeS: LIFE, widthStartM: 1, widthEndM: 3, alpha: 0.5, y: 0.1 };
const POSITION_COMPONENTS = 3;
const COLOR_COMPONENTS = 4;
const VERTICES_PER_POINT = 2;
const INDICES_PER_QUAD = 6;

describe("the wake's trail", () => {
  it("makes the anchor, then the live stern point at once, then a point every spacing", () => {
    const trail = createTrail(CAPACITY);
    pushTrail(trail, 0, 0, SPACING);
    expect(trail.count).toBe(1);
    pushTrail(trail, 0.2, 0, SPACING);
    expect(trail.count).toBe(2);
    // In between the live point rides on the stern and stays the newest, its age reset.
    ageTrail(trail, 0.5, LIFE);
    pushTrail(trail, 0.4, 0, SPACING);
    expect(trail.count).toBe(2);
    expect(trail.x[trail.head]).toBeCloseTo(0.4, 6);
    expect(trail.age[trail.head]).toBe(0);
    // A spacing from the last fixed point (the anchor): the live point is left behind.
    pushTrail(trail, 1.1, 0, SPACING);
    expect(trail.count).toBe(3);
    expect(trail.x[trail.head]).toBeCloseTo(1.1, 6);
  });

  it("grows by one point per spacing sailed, in the small steps of a frame", () => {
    const trail = createTrail(BOAT_WAKE.capacity);
    const step = 0.2;
    const distance = 5;
    for (let travelled = 0; travelled <= distance; travelled += step) {
      pushTrail(trail, travelled, 0, BOAT_WAKE.spacingM);
    }
    const expected = distance / BOAT_WAKE.spacingM;
    // The anchor and the live point come on top of the fixed ones.
    expect(trail.count).toBeGreaterThanOrEqual(Math.floor(expected));
    expect(trail.count).toBeLessThanOrEqual(Math.ceil(expected) + 2);
  });

  it("has a ribbon (two points or more) within a second of sailing at the top speed", () => {
    const trail = createTrail(BOAT_WAKE.capacity);
    const fullSpeed = 11.5;
    const step = 1 / 60;
    for (let i = 0; i < 60; i += 1) {
      pushTrail(trail, i * fullSpeed * step, 0, BOAT_WAKE.spacingM);
      ageTrail(trail, step, BOAT_WAKE.lifeS);
    }
    expect(trail.count).toBeGreaterThanOrEqual(2);
    expect(trail.count).toBeLessThanOrEqual(BOAT_WAKE.capacity);
  });

  it("holds the fastest boat's whole life of points", () => {
    const trail = createTrail(BOAT_WAKE.capacity);
    const speed = BOAT_SIM.maxSpeedMps * BOAT_SIM.boostFactor;
    const step = 1 / 60;
    for (let i = 0; i < 60 * 10; i += 1) {
      pushTrail(trail, i * speed * step, 0, BOAT_WAKE.spacingM);
      ageTrail(trail, step, BOAT_WAKE.lifeS);
      // The oldest point is dropped by age, never overwritten by the ring.
      expect(trail.count).toBeLessThan(BOAT_WAKE.capacity);
    }
  });

  it("is a ring: past its capacity the oldest point goes, nothing grows", () => {
    const trail = createTrail(CAPACITY);
    const buffers = [trail.x, trail.z, trail.age];
    for (let i = 0; i < CAPACITY * 3; i += 1) pushTrail(trail, i * 2 * SPACING, 0, SPACING);
    expect(trail.count).toBe(CAPACITY);
    expect([trail.x, trail.z, trail.age]).toEqual(buffers);
    expect(trail.x.length).toBe(CAPACITY);
  });

  it("ages its points and drops the ones older than their life, the oldest first", () => {
    const trail = createTrail(CAPACITY);
    pushTrail(trail, 0, 0, SPACING);
    ageTrail(trail, 1.5, LIFE);
    pushTrail(trail, 5, 0, SPACING);
    ageTrail(trail, 1, LIFE);
    expect(trail.count).toBe(1);
    expect(trail.x[trail.head]).toBe(5);
    ageTrail(trail, LIFE + 1, LIFE);
    expect(trail.count).toBe(0);
  });

  it("clears", () => {
    const trail = createTrail(CAPACITY);
    pushTrail(trail, 0, 0, SPACING);
    clearTrail(trail);
    expect(trail.count).toBe(0);
  });
});

describe("the wake's ribbon", () => {
  const vertices = CAPACITY * VERTICES_PER_POINT;

  it("writes two vertices per point across the path, widening and fading with age", () => {
    const trail = createTrail(CAPACITY);
    // A boat sailing east: the newest point is the easternmost.
    for (let i = 0; i < 3; i += 1) {
      pushTrail(trail, i * 2 * SPACING, 0, SPACING);
      ageTrail(trail, 0.5, LIFE);
    }
    const positions = new Float32Array(vertices * POSITION_COMPONENTS);
    const colors = new Float32Array(vertices * COLOR_COMPONENTS);
    const indices = writeRibbon(trail, positions, colors, STYLE);
    expect(indices).toBe((trail.count - 1) * INDICES_PER_QUAD);
    // The newest point (first) is the narrowest and the most opaque.
    const width = (point: number) =>
      Math.abs(
        (positions[point * VERTICES_PER_POINT * POSITION_COMPONENTS + 2] ?? 0) -
          (positions[(point * VERTICES_PER_POINT + 1) * POSITION_COMPONENTS + 2] ?? 0),
      );
    expect(width(0)).toBeLessThan(width(2));
    const alpha = (point: number) =>
      colors[point * VERTICES_PER_POINT * COLOR_COMPONENTS + COLOR_COMPONENTS - 1] ?? 0;
    expect(alpha(0)).toBeGreaterThan(alpha(2));
    expect(positions[1]).toBeCloseTo(STYLE.y, 6);
    for (const value of positions) expect(Number.isFinite(value)).toBe(true);
  });

  it("keeps the ribbon finite and across the path when a live point has just been left behind", () => {
    const trail = createTrail(CAPACITY);
    for (let i = 0; i < 4; i += 1) pushTrail(trail, i * SPACING * 0.6, 0, SPACING);
    const positions = new Float32Array(vertices * POSITION_COMPONENTS);
    const colors = new Float32Array(vertices * COLOR_COMPONENTS);
    writeRibbon(trail, positions, colors, STYLE);
    for (const value of positions.subarray(0, trail.count * VERTICES_PER_POINT * 3)) {
      expect(Number.isFinite(value)).toBe(true);
    }
    // Sailing along x, the two vertices of the newest point differ in z (across), not in x.
    expect(positions[0]).toBeCloseTo(positions[POSITION_COMPONENTS] ?? 0, 5);
    expect(positions[2]).not.toBeCloseTo(positions[POSITION_COMPONENTS + 2] ?? 0, 3);
  });

  it("uses no triangles for one point or none", () => {
    const trail = createTrail(CAPACITY);
    const positions = new Float32Array(vertices * POSITION_COMPONENTS);
    const colors = new Float32Array(vertices * COLOR_COMPONENTS);
    expect(writeRibbon(trail, positions, colors, STYLE)).toBe(0);
    pushTrail(trail, 0, 0, SPACING);
    expect(writeRibbon(trail, positions, colors, STYLE)).toBe(0);
  });

  it("indexes a quad between each point and the next, inside the vertex buffer", () => {
    const indices = ribbonIndices(BOAT_WAKE.capacity);
    expect(indices).toHaveLength((BOAT_WAKE.capacity - 1) * INDICES_PER_QUAD);
    expect(Math.max(...indices)).toBe(BOAT_WAKE.capacity * VERTICES_PER_POINT - 1);
  });
});
