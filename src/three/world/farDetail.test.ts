import { Group, Mesh, BoxGeometry } from "three";
import { describe, expect, it } from "vitest";

import { FAR_FLOWERS, FAR_HOUSES } from "@/config/farDetail";
import { HOUSES } from "@/config/routes";
import { PLAZA } from "@/config/world";

import {
  FAR_FLOWERS_FLAG,
  FAR_HOUSES_NAME,
  WILDFLOWERS_NAME,
  houseGroupName,
} from "../builders/contract";

import { createFarDetail, updateFarDetail } from "./farDetail";

/** A world of one one-metre house at the origin, its far version and the flowers. */
function fixture() {
  const world = new Group();
  const house = new Group();
  house.name = houseGroupName(HOUSES[0]?.id ?? "");
  const near = new Mesh(new BoxGeometry(1, 1, 1));
  house.add(near);
  const far = new Group();
  far.name = FAR_HOUSES_NAME;
  const stand = new Mesh(new BoxGeometry(1, 1, 1));
  stand.visible = false;
  far.add(stand);
  const flowers = new Group();
  flowers.name = WILDFLOWERS_NAME;
  flowers.userData[FAR_FLOWERS_FLAG] = true;
  world.add(house, far, flowers);
  return { world, near, stand, flowers };
}

const HALF_HOUSE = 0.5;
const viewerAt = (cameraZ: number, fitScale = 1) => ({
  camera: { x: 0, z: cameraZ },
  eye: { x: PLAZA.center.x, z: PLAZA.center.z, wide: false },
  fitScale,
});

describe("updateFarDetail: the houses", () => {
  const beyond = HALF_HOUSE + FAR_HOUSES.beyondM + 1;

  it("swaps to the far version beyond the limit and back only past the hysteresis", () => {
    const { world, near, stand } = fixture();
    const state = createFarDetail();
    updateFarDetail(state, world, viewerAt(beyond));
    expect([near.visible, stand.visible]).toEqual([false, true]);
    updateFarDetail(state, world, viewerAt(beyond - 2));
    expect([near.visible, stand.visible]).toEqual([false, true]);
    updateFarDetail(state, world, viewerAt(beyond - 2 - FAR_HOUSES.hysteresisM));
    expect([near.visible, stand.visible]).toEqual([true, false]);
  });

  it("takes a larger limit on a screen whose camera orbits further out, never a smaller one", () => {
    const { world, near } = fixture();
    const state = createFarDetail();
    updateFarDetail(state, world, viewerAt(beyond, 4));
    expect(near.visible).toBe(true);
    updateFarDetail(state, world, viewerAt(beyond - 2, 0.5));
    expect(near.visible).toBe(true);
  });

  it("leaves a world without a far version as it is", () => {
    const { world, near } = fixture();
    world.getObjectByName(FAR_HOUSES_NAME)?.removeFromParent();
    updateFarDetail(createFarDetail(), world, viewerAt(beyond));
    expect(near.visible).toBe(true);
  });
});

describe("updateFarDetail: the flowers", () => {
  const eyeAt = (distanceM: number, wide = false) => ({
    ...viewerAt(0),
    eye: { x: PLAZA.center.x, z: PLAZA.center.z + distanceM, wide },
  });

  it("hides them when the viewer is far from the plaza, or sees from very far out", () => {
    const { world, flowers } = fixture();
    const state = createFarDetail();
    updateFarDetail(state, world, eyeAt(FAR_FLOWERS.beyondM + 1));
    expect(flowers.visible).toBe(false);
    updateFarDetail(state, world, eyeAt(FAR_FLOWERS.beyondM - FAR_FLOWERS.hysteresisM - 1));
    expect(flowers.visible).toBe(true);
    updateFarDetail(state, world, eyeAt(0, true));
    expect(flowers.visible).toBe(false);
  });
});
