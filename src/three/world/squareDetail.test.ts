import { BoxGeometry, Group, Mesh } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { DISTRICTS } from "@/config/districts";
import { SQUARE_DETAIL } from "@/config/squareDetail";
import { PLAZA } from "@/config/world";

import { SQUARE_DETAIL_FLAG, SQUARE_FAR_FLAG } from "@/three/builders/contract";
import { buildWorld } from "@/three/builders/buildWorld";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { referenceEye, setReferenceEye } from "../camera/referenceEye";
import { writeRigPose } from "../camera/rigMath";
import { detailVisible } from "./detailVisibility";
import {
  createSquareDetail,
  createSquareFar,
  groundBoxOf,
  squareDetailLimits,
  squareLifeVisible,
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
    for (const layer of [SQUARE_DETAIL.view, SQUARE_DETAIL.far]) {
      expect(layer.beyondM - layer.hysteresisM).toBeGreaterThan(
        CAMERA.distance.max + SHADOW_MARGIN_M,
      );
    }
  });

  it("makes the far layer reach further than the small props", () => {
    expect(SQUARE_DETAIL.far.beyondM).toBeGreaterThan(SQUARE_DETAIL.view.beyondM);
  });

  it("hides them from the camera at the gym", () => {
    const { arrival } = DISTRICTS.gym;
    // The camera orbits behind the character (south of the arrival, as it looks north) at the default distance.
    updateSquareDetail(state, world, arrival.x, arrival.z + CAMERA.distance.default);
    expect(props.map((child) => child.visible)).toEqual(props.map(() => false));
  });

  it("shows them from cameras as far from the plaza's rim as the camera may orbit", () => {
    const pose = { position: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } };
    for (const fitScale of FIT_SCALES) {
      for (let step = 0; step < RING_STEPS; step += 1) {
        const angle = (step / RING_STEPS) * Math.PI * 2;
        for (const child of props) child.visible = false;
        const focus = {
          x: Math.cos(angle) * PLAZA.radius,
          z: Math.sin(angle) * PLAZA.radius,
        };
        // The pose the rig really writes on such a screen, zoomed all the way out.
        writeRigPose(
          { ...focus, y: 0 },
          CAMERA.distance.max,
          CAMERA.referenceAspect,
          pose,
          fitScale,
        );
        setReferenceEye(focus, pose.position, fitScale);
        const eye = referenceEye();
        updateSquareDetail(state, world, eye.x, eye.z);
        expect(
          props.map((child) => child.visible),
          `fit scale ${fitScale}, angle step ${step}`,
        ).toEqual(props.map(() => true));
      }
    }
  });
});

describe("the square's large props in the built world", () => {
  const world = buildWorld(createFlatMaterialSet());
  const props = world.children.filter((child) => child.userData[SQUARE_FAR_FLAG] === true);
  const lunapark = DISTRICTS.lunapark.arrival;

  it("flags the fountain, the stalls, the treehouse, the bushes, the rose bushes and the fences", () => {
    expect(props.map((child) => child.name).sort()).toEqual(
      ["bushes", "fences", "fountain", "market-stalls", "rose-bushes", "treehouse"].sort(),
    );
  });

  it("never flags the houses, the trees or the mountains (the horizon stays)", () => {
    const small = new Set([
      "trees:round",
      "trees:cypress",
      "trees:pine",
      "forest:round",
      "forest:pine",
    ]);
    for (const child of world.children) {
      if (small.has(child.name)) expect(child.userData[SQUARE_FAR_FLAG]).toBeUndefined();
    }
  });

  it("hides them from the camera at the fun-fair and shows them again from the square", () => {
    const state = createSquareFar();
    const limits = squareDetailLimits(1, { beyondM: 0, hysteresisM: 0 }, SQUARE_DETAIL.far);
    updateSquareDetail(state, world, lunapark.x, lunapark.z + CAMERA.distance.default, limits);
    expect(props.map((child) => child.visible)).toEqual(props.map(() => false));
    updateSquareDetail(state, world, 0, PLAZA.radius + CAMERA.distance.default, limits);
    expect(props.map((child) => child.visible)).toEqual(props.map(() => true));
  });

  it("reports when a prop is shown again, so the static shadow map can be drawn once more", () => {
    const state = createSquareFar();
    const limits = squareDetailLimits(1, { beyondM: 0, hysteresisM: 0 }, SQUARE_DETAIL.far);
    expect(updateSquareDetail(state, world, lunapark.x, lunapark.z + 24, limits)).toBe(false);
    expect(updateSquareDetail(state, world, 0, PLAZA.radius + 24, limits)).toBe(true);
    expect(updateSquareDetail(state, world, 0, PLAZA.radius + 24, limits)).toBe(false);
  });
});

describe("squareLifeVisible (cats, dogs and pigeons)", () => {
  const { beyondM, hysteresisM } = SQUARE_DETAIL.life;
  const edge = PLAZA.radius;

  it("is shown from cameras near the plaza and hidden from the far districts", () => {
    expect(squareLifeVisible(0, edge + CAMERA.distance.max, true)).toBe(true);
    expect(squareLifeVisible(0, edge + beyondM - 1, true)).toBe(true);
    expect(squareLifeVisible(0, edge + beyondM + 1, true)).toBe(false);
    expect(
      squareLifeVisible(DISTRICTS.lunapark.arrival.x, DISTRICTS.lunapark.arrival.z, true),
    ).toBe(false);
  });

  it("comes back only once the hysteresis closer", () => {
    expect(squareLifeVisible(0, edge + beyondM - 1, false)).toBe(false);
    expect(squareLifeVisible(0, edge + beyondM - hysteresisM - 1, false)).toBe(true);
  });

  it("stays drawn whenever the camera is within the zoom limit of the plaza", () => {
    expect(beyondM - hysteresisM).toBeGreaterThan(CAMERA.distance.max);
  });
});
