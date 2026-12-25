import { Box3, Vector3, type Group, type Object3D } from "three";
import { describe, expect, it } from "vitest";

import { ROOM_PROPS } from "@/config/rooms";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { countStats } from "../../stats";

import { addFloorLantern } from "./floorLamp";
import { ROOM_ANCHORS, RoomKit } from "./kit";

/** One lamp stays a small part of a room's triangles. */
const TRIANGLE_CAP = 2000;
const FIT = 0.001;

const kit = new RoomKit();
addFloorLantern(kit);
const lamp: Group = kit.toGroup(createFlatMaterialSet());
const bounds = new Box3().setFromObject(lamp);

function part(name: string): Object3D {
  const found = lamp.getObjectByName(name);
  if (found === undefined) throw new Error(`the lamp has no ${name}`);
  return found;
}

describe("the rooms' standing lamp", () => {
  it("stands on the floor inside its footprint", () => {
    const { width, depth } = ROOM_PROPS.footprint.floorLantern;
    const size = bounds.getSize(new Vector3());
    expect(bounds.min.y).toBeCloseTo(0);
    expect(size.x).toBeLessThanOrEqual(width + FIT);
    expect(size.z).toBeLessThanOrEqual(depth + FIT);
  });

  it("is brass, dark wood and a glowing bulb", () => {
    for (const name of ["flat", "timber", "glass"]) expect(part(name)).toBeDefined();
    expect(countStats(lamp).triangles).toBeLessThanOrEqual(TRIANGLE_CAP);
  });

  it("puts its light where the bulb is, clear of the brass above and below", () => {
    const anchor = part(ROOM_ANCHORS.lamp).position;
    const bulb = new Box3().setFromObject(part("glass"));
    const centre = bulb.getCenter(new Vector3());
    expect(anchor.x).toBeCloseTo(centre.x, 2);
    expect(anchor.y).toBeCloseTo(centre.y, 2);
    expect(anchor.z).toBeCloseTo(centre.z, 2);
    expect(bulb.min.y).toBeGreaterThan(bounds.min.y);
    expect(bulb.max.y).toBeLessThan(bounds.max.y);
  });
});
