import { afterEach, describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { DISTRICT_SHELL } from "@/config/districts";
import { SQUARE_DETAIL } from "@/config/squareDetail";

import { districtViewFor, type DistrictView } from "../world/districtVisibility";
import { squareDetailLimits } from "../world/squareDetail";
import {
  closeUpScale,
  fitScaleInUse,
  setCloseUpBlend,
  stepCloseUpBlend,
  wantsCloseUp,
} from "./closeUp";
import { solveFitScale } from "./framing";

const PHONE_ASPECT = 390 / 844;
const WIDE_ASPECT = 1440 / 900;
const CAP = CAMERA.closeUp.maxFitScale;
const FRAME_S = 1 / 60;

afterEach(() => setCloseUpBlend(0));

describe("wantsCloseUp", () => {
  it("is wanted while driving and on the pier, not elsewhere", () => {
    expect(wantsCloseUp("driving", null)).toBe(true);
    expect(wantsCloseUp("driving", "park")).toBe(true);
    expect(wantsCloseUp("none", "pier")).toBe(true);
    expect(wantsCloseUp("seated", "pier")).toBe(true);
    expect(wantsCloseUp("none", "park")).toBe(false);
    expect(wantsCloseUp("none", null)).toBe(false);
    expect(wantsCloseUp("heading", "garden")).toBe(false);
  });
});

describe("closeUpScale", () => {
  it("leaves the scale alone at blend 0 and caps it at blend 1", () => {
    expect(closeUpScale(4.66, 0)).toBe(4.66);
    expect(closeUpScale(4.66, 1)).toBe(CAP);
    expect(closeUpScale(4.66, 0.5)).toBeCloseTo((4.66 + CAP) / 2);
  });

  it("never raises a scale that is under the cap (wide screens)", () => {
    const wide = solveFitScale(WIDE_ASPECT);
    expect(wide).toBeLessThanOrEqual(CAP);
    for (const blend of [0, 0.3, 1]) expect(closeUpScale(wide, blend)).toBe(wide);
  });

  it("really is closer on a phone: the 390 x 844 screen is above the cap", () => {
    expect(solveFitScale(PHONE_ASPECT)).toBeGreaterThan(CAP);
  });
});

describe("stepCloseUpBlend", () => {
  it("glides to 1 and back to 0, and snaps when asked", () => {
    let blend = 0;
    for (let frame = 0; frame < 6 * 60; frame += 1)
      blend = stepCloseUpBlend(blend, true, FRAME_S, false);
    expect(blend).toBeGreaterThan(0.99);
    const one = stepCloseUpBlend(0, true, FRAME_S, false);
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(0.2);
    for (let frame = 0; frame < 6 * 60; frame += 1)
      blend = stepCloseUpBlend(blend, false, FRAME_S, false);
    expect(blend).toBeLessThan(0.01);
    expect(stepCloseUpBlend(0, true, FRAME_S, true)).toBe(1);
    expect(stepCloseUpBlend(1, false, FRAME_S, true)).toBe(0);
  });
});

describe("the visibility limits use the capped scale", () => {
  it("fitScaleInUse is the camera's scale, and the limits derived from it match it", () => {
    const uncapped = solveFitScale(PHONE_ASPECT);
    expect(fitScaleInUse(PHONE_ASPECT)).toBeCloseTo(uncapped, 6);
    setCloseUpBlend(1);
    const scale = fitScaleInUse(PHONE_ASPECT);
    expect(scale).toBe(CAP);

    const out: DistrictView = { hideBeyondM: 0, hysteresisM: 0, detailBeyondM: 0 };
    districtViewFor(scale, out, DISTRICT_SHELL.view);
    expect(out.hideBeyondM).toBeCloseTo(DISTRICT_SHELL.view.hideBeyondM * CAP);
    expect(out.hideBeyondM).toBeLessThan(DISTRICT_SHELL.view.hideBeyondM * uncapped);

    const limits = { beyondM: 0, hysteresisM: 0 };
    squareDetailLimits(scale, limits);
    expect(limits.beyondM).toBeCloseTo(SQUARE_DETAIL.view.beyondM * CAP);
  });

  it("changes nothing on a wide screen", () => {
    setCloseUpBlend(1);
    expect(fitScaleInUse(WIDE_ASPECT)).toBe(solveFitScale(WIDE_ASPECT));
  });
});
