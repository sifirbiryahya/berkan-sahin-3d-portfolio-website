import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { COASTER } from "@/config/lunapark/coaster";
import { OCCLUDERS, type OccluderBox } from "@/config/occluders";
import { DOOR_FRONT_DISTANCE, SPAWN_POINT, WORLD_HOUSES } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { crossesBox, hiddenShareStep, isHidden } from "./occlusion";

const HEIGHT_M = CHARACTER.body.heightM * CHARACTER.scale;
const ELEVATION = degToRad(20);
const ORBIT_M = 23.5;

const box = (over: Partial<OccluderBox> = {}): OccluderBox => ({
  x: 0,
  z: 5,
  yawDeg: 0,
  width: 4,
  depth: 1,
  bottomY: 0,
  topY: 6,
  ...over,
});

/** The camera behind a walker at (x, z): due south of it, as on the square. */
const eyeFor = (x: number, z: number) => ({
  x,
  y: ORBIT_M * Math.sin(ELEVATION),
  z: z + ORBIT_M * Math.cos(ELEVATION),
});
const hiddenAt = (x: number, z: number, boxes: readonly OccluderBox[]) =>
  isHidden({ x, y: 0, z }, HEIGHT_M, eyeFor(x, z), boxes);

describe("crossesBox", () => {
  const eye = { x: 0, y: 1, z: 10 };

  it("finds a box on the line and none beside, above, under or behind it", () => {
    expect(crossesBox(0, 1, 0, eye, box())).toBe(true);
    expect(crossesBox(0, 1, 0, eye, box({ x: 3 }))).toBe(false);
    expect(crossesBox(0, 1, 0, eye, box({ topY: 0.5 }))).toBe(false);
    expect(crossesBox(0, 1, 0, eye, box({ bottomY: 2 }))).toBe(false);
    expect(crossesBox(0, 1, 0, eye, box({ z: -5 }))).toBe(false);
    expect(crossesBox(0, 1, 0, eye, box({ z: 15 }))).toBe(false);
  });

  it("turns with the box", () => {
    const long = box({ x: 1.5, width: 6, depth: 0.5 });
    expect(crossesBox(0, 1, 0, eye, long)).toBe(true);
    expect(crossesBox(0, 1, 0, eye, { ...long, yawDeg: 90 })).toBe(false);
  });
});

describe("isHidden", () => {
  it("counts the character as hidden when at most one of the heights looked at is seen", () => {
    expect(hiddenAt(0, 0, [box()])).toBe(true);
    expect(hiddenAt(0, 0, [])).toBe(false);
    // A low wall in front of the feet leaves the rest in sight.
    expect(hiddenAt(0, 0, [box({ z: 1, depth: 0.2, topY: HEIGHT_M * 0.4 })])).toBe(false);
  });

  it("sees the character on the open square and at every door", () => {
    expect(hiddenAt(SPAWN_POINT.x, SPAWN_POINT.z, OCCLUDERS)).toBe(false);
    const { about } = WORLD_HOUSES;
    expect(hiddenAt(about.doorApproachPoint.x, about.doorApproachPoint.z, OCCLUDERS)).toBe(false);
  });

  it("does not mark a character in plain sight beside the fun house", () => {
    expect(hiddenAt(-29, 86, OCCLUDERS)).toBe(false);
  });

  it("loses it behind a house and behind the coaster's sign", () => {
    const { position, footprint } = WORLD_HOUSES.about;
    const behindZ = position.z - footprint.depth / 2 - DOOR_FRONT_DISTANCE;
    expect(hiddenAt(position.x, behindZ, OCCLUDERS)).toBe(true);
    const { center } = COASTER.signBoard;
    // The board hangs high: it is in the way of whoever is far enough north of it.
    expect(hiddenAt(center.x, center.z - 11.5, OCCLUDERS)).toBe(true);
    expect(hiddenAt(center.x, center.z - 4, OCCLUDERS)).toBe(false);
  });
});

describe("hiddenShareStep", () => {
  it("comes and goes over the fade time", () => {
    const { fadeS } = CHARACTER.beacon.hidden;
    expect(hiddenShareStep(0, true, fadeS / 2)).toBeCloseTo(0.5);
    expect(hiddenShareStep(0.5, true, fadeS)).toBe(1);
    expect(hiddenShareStep(1, false, fadeS / 2)).toBeCloseTo(0.5);
    expect(hiddenShareStep(0.2, false, fadeS)).toBe(0);
  });
});
