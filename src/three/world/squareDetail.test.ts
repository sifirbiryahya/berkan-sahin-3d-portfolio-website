import { BoxGeometry, Group, Mesh } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { DISTRICTS } from "@/config/districts";
import { SQUARE_DETAIL } from "@/config/squareDetail";
import { PLAZA } from "@/config/world";

import { SQUARE_DETAIL_FLAG } from "@/three/builders/contract";
import { buildWorld } from "@/three/builders/buildWorld";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { detailVisible } from "./detailVisibility";
import {
  createSquareDetail,
  groundBoxOf,
  squareDetailLimits,
  updateSquareDetail,
} from "./squareDetail";

/** Slack between the shadow-map rule and the furthest camera (the camera's smoothing lags a little). */
const SHADOW_MARGIN_M = 5;
const FAR_M = 500;
const RING_STEPS = 16;
/** Fit scales of the camera (`CAMERA.fit`): a 16:9 screen, and a narrow phone screen (up to about 4.7). */
const FIT_SCALES = [1, 4.7] as const;
const BOX = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };

function flaggedBox(): Group {
  const group = new Group();
  group.userData[SQUARE_DETAIL_FLAG] = true;
  group.add(new Mesh(new BoxGeometry(10, 1, 10)).translateX(5).translateZ(5));
  return group;
}

describe("detailVisible", () => {
  it("hides beyond the limit and shows again only the hysteresis closer", () => {
    expect(detailVisible(BOX, 5, 65, true, 60, 10)).toBe(true);
    expect(detailVisible(BOX, 5, 71, true, 60, 10)).toBe(false);
    expect(detailVisible(BOX, 5, 65, false, 60, 10)).toBe(false);
    expect(detailVisible(BOX, 5, 61, false, 60, 10)).toBe(false);
    expect(detailVisible(BOX, 5, 59, false, 60, 10)).toBe(true);
  });
});

describe("updateSquareDetail", () => {
  const view = SQUARE_DETAIL.view;

  it("hides a flagged child of the world from afar and shows it again from near", () => {
    const world = new Group();
    const flagged = flaggedBox();
    const plain = new Group();
    world.add(flagged, plain);
    const state = createSquareDetail();
    expect(groundBoxOf(flagged)).toEqual(BOX);

    updateSquareDetail(state, world, 5, FAR_M);
    expect(flagged.visible).toBe(false);
    expect(plain.visible).toBe(true);
    updateSquareDetail(state, world, 5, 10 + view.beyondM - 1);
    expect(flagged.visible).toBe(false);
    updateSquareDetail(state, world, 5, 10 + view.beyondM - view.hysteresisM - 1);
    expect(flagged.visible).toBe(true);
  });

  it("finds a flagged child that a later build stage added", () => {
    const world = new Group();
    const state = createSquareDetail();
    updateSquareDetail(state, world, 5, FAR_M);
    const late = flaggedBox();
    world.add(late);
    updateSquareDetail(state, world, 5, FAR_M);
    expect(late.visible).toBe(false);
  });
});

describe("the square's props in the built world", () => {
  const world = buildWorld(createFlatMaterialSet());
  const state = createSquareDetail();
  const props = world.children.filter((child) => child.userData[SQUARE_DETAIL_FLAG] === true);

  it("flags the lanterns, planters, clutter and flower bushes", () => {
    expect(props.map((child) => child.name).sort()).toEqual(
      ["clutter", "flower-bushes", "lanterns", "planters"].sort(),
    );
  });

  it("keeps them drawn whenever the static shadow map is drawn (camera within reach of the square)", () => {
    expect(SQUARE_DETAIL.view.beyondM - SQUARE_DETAIL.view.hysteresisM).toBeGreaterThan(
      CAMERA.distance.max + SHADOW_MARGIN_M,
    );
  });

  it("hides them from the camera at the gym (a 16:9 screen)", () => {
    const { arrival } = DISTRICTS.gym;
    // The camera orbits behind the character (south of the arrival, as it looks north) at the default distance.
    const limits = squareDetailLimits(1, { beyondM: 0, hysteresisM: 0 });
    updateSquareDetail(state, world, arrival.x, arrival.z + CAMERA.distance.default, limits);
    expect(props.map((child) => child.visible)).toEqual(props.map(() => false));
  });

  it("shows them from cameras as far from the plaza's rim as the camera may orbit", () => {
    for (const fitScale of FIT_SCALES) {
      const limits = squareDetailLimits(fitScale, { beyondM: 0, hysteresisM: 0 });
      const reach = PLAZA.radius + CAMERA.distance.max * fitScale;
      for (let step = 0; step < RING_STEPS; step += 1) {
        const angle = (step / RING_STEPS) * Math.PI * 2;
        for (const child of props) child.visible = false;
        updateSquareDetail(state, world, Math.cos(angle) * reach, Math.sin(angle) * reach, limits);
        expect(
          props.map((child) => child.visible),
          `fit scale ${fitScale}, angle step ${step}`,
        ).toEqual(props.map(() => true));
      }
    }
  });
});
