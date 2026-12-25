import { afterEach, describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { DISTRICT_SHELL } from "@/config/districts";
import { SQUARE_DETAIL } from "@/config/squareDetail";

import type { PlayerSim } from "../character/playerSim";
import { districtViewFor } from "../world/districtVisibility";
import { squareDetailLimits } from "../world/squareDetail";
import {
  closeUpCap,
  closeUpLookNearerM,
  closeUpScale,
  createCloseUp,
  fitScaleInUse,
  setCloseUp,
  stationView,
  stepCloseUp,
  stepLookNearer,
  type CloseUp,
} from "./closeUp";
import { solveFitScale } from "./framing";

const PHONE_ASPECT = 390 / 844;
const WIDE_ASPECT = 1440 / 900;
const CAP = CAMERA.closeUp.maxFitScale;
const STATION_CAP = CAMERA.closeUp.stationMaxFitScale;
const FRAME_S = 1 / 60;
const SETTLE_FRAMES = 6 * 60;

afterEach(() => setCloseUp(createCloseUp()));

/** Only what `closeUpCap` reads of an activity. */
function activity(kind: string, extra: object = {}): PlayerSim["activity"] {
  return { kind, ...extra } as unknown as PlayerSim["activity"];
}

function exercising(phase: string): PlayerSim["activity"] {
  return activity("exercising", { phase });
}

/** Runs the camera for `frames` frames; returns the phone's largest change of scale in one frame. */
function run(state: CloseUp, cap: number | null, frames = SETTLE_FRAMES): number {
  const fit = solveFitScale(PHONE_ASPECT);
  let largestStep = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    const before = closeUpScale(fit, state);
    stepCloseUp(state, cap, FRAME_S, false);
    largestStep = Math.max(largestStep, Math.abs(closeUpScale(fit, state) - before));
  }
  return largestStep;
}

describe("closeUpCap", () => {
  it("is the common cap while driving, riding and on the pier, and none elsewhere", () => {
    expect(closeUpCap(activity("driving"), null)).toBe(CAP);
    expect(closeUpCap(activity("driving"), "park")).toBe(CAP);
    for (const phase of ["boarding", "running", "stopping"]) {
      expect(closeUpCap(activity("riding", { phase }), "lunapark"), phase).toBe(CAP);
    }
    expect(closeUpCap(activity("riding", { phase: "waiting" }), "lunapark")).toBeNull();
    expect(closeUpCap(activity("none"), "pier")).toBe(CAP);
    expect(closeUpCap(activity("seated"), "pier")).toBe(CAP);
    expect(closeUpCap(activity("none"), "park")).toBeNull();
    expect(closeUpCap(activity("none"), null)).toBeNull();
    expect(closeUpCap(activity("heading"), "gym")).toBeNull();
  });

  it("is the station's closer cap from getting on until the character has got off", () => {
    expect(STATION_CAP).toBeLessThan(CAP);
    expect(closeUpCap(exercising("taking"), "gym")).toBe(STATION_CAP);
    expect(closeUpCap(exercising("repeating"), "gym")).toBe(STATION_CAP);
    expect(closeUpCap(exercising("leaving"), "gym")).toBe(STATION_CAP);
  });
});

describe("stationView", () => {
  const toStation = activity("heading", { target: { kind: "station", stationId: "squat" } });
  const toSeat = activity("heading", { target: { kind: "seat", seatId: "bench" } });

  it("holds the close view over the whole walk from one station to the next", () => {
    const visit = [exercising("repeating"), exercising("leaving"), toStation, toStation];
    let held = false;
    for (const step of [...visit, exercising("taking"), exercising("repeating")]) {
      held = stationView(step, held);
      expect(held).toBe(true);
      expect(closeUpCap(step, "gym", held)).toBe(STATION_CAP);
    }
  });

  it("goes out on a walk to anywhere else, and does not come in on the way from elsewhere", () => {
    for (const away of [toSeat, activity("heading", { target: { kind: "ride" } })]) {
      expect(stationView(away, true)).toBe(false);
      expect(closeUpCap(away, "gym", stationView(away, true))).toBeNull();
    }
    expect(stationView(activity("none"), true)).toBe(false);
    expect(stationView(toStation, false)).toBe(false);
    // Once dropped it stays dropped: a new walk to a station starts from the ordinary view.
    expect(stationView(toStation, stationView(activity("none"), true))).toBe(false);
  });
});

describe("closeUpScale", () => {
  it("leaves the scale alone at blend 0 and caps it at blend 1", () => {
    expect(closeUpScale(4.66, { blend: 0, cap: CAP })).toBe(4.66);
    expect(closeUpScale(4.66, { blend: 1, cap: CAP })).toBe(CAP);
    expect(closeUpScale(4.66, { blend: 0.5, cap: CAP })).toBeCloseTo((4.66 + CAP) / 2);
  });

  it("leaves a wide screen alone, also when the cap is below its scale", () => {
    const wide = solveFitScale(WIDE_ASPECT);
    expect(wide).toBeLessThan(CAMERA.closeUp.narrow.from);
    for (const cap of [CAP, STATION_CAP]) {
      for (const blend of [0, 0.3, 1]) expect(closeUpScale(wide, { blend, cap })).toBe(wide);
    }
  });

  it("comes in evenly between a wide and a narrow screen, so turning a tablet does not jump", () => {
    const { from, to } = CAMERA.closeUp.narrow;
    const capped = { blend: 1, cap: STATION_CAP };
    expect(to).toBeLessThanOrEqual(CAP);
    expect(closeUpScale(from, capped)).toBe(from);
    expect(closeUpScale(to, capped)).toBeCloseTo(STATION_CAP, 6);
    const step = (to - from) / 1000;
    let largest = 0;
    for (let fit = from - step; fit < to + step; fit += step) {
      largest = Math.max(
        largest,
        Math.abs(closeUpScale(fit + step, capped) - closeUpScale(fit, capped)),
      );
    }
    expect(largest).toBeLessThan(4 * step);
  });

  it("really is closer on a phone: the 390 x 844 screen is above the cap", () => {
    expect(solveFitScale(PHONE_ASPECT)).toBeGreaterThan(CAP);
  });
});

describe("stepCloseUp", () => {
  it("glides to 1 and back to 0, and snaps when asked", () => {
    const state = createCloseUp();
    stepCloseUp(state, CAP, FRAME_S, false);
    expect(state.blend).toBeGreaterThan(0);
    expect(state.blend).toBeLessThan(0.2);
    run(state, CAP);
    expect(state.blend).toBeGreaterThan(0.99);
    run(state, null);
    expect(state.blend).toBeLessThan(0.01);
    stepCloseUp(state, STATION_CAP, FRAME_S, true);
    expect(state).toMatchObject({ blend: 1, cap: STATION_CAP });
    stepCloseUp(state, null, FRAME_S, true);
    expect(state).toMatchObject({ blend: 0, cap: STATION_CAP });
  });

  it("moves from one cap to another without a jump, and keeps the cap while blending out", () => {
    const fit = solveFitScale(PHONE_ASPECT);
    const smallStep = (fit - STATION_CAP) / 10;
    const state = createCloseUp();
    expect(run(state, CAP)).toBeLessThan(smallStep);
    expect(run(state, STATION_CAP)).toBeLessThan((CAP - STATION_CAP) / 10);
    expect(state.cap).toBeCloseTo(STATION_CAP, 4);

    stepCloseUp(state, null, FRAME_S, false);
    expect(state.cap).toBeCloseTo(STATION_CAP, 4);
    expect(run(state, null)).toBeLessThan(smallStep);
    expect(closeUpScale(fit, state)).toBeCloseTo(fit, 4);
  });

  it("takes the new cap at once when the old one is out of the picture", () => {
    const state = createCloseUp();
    run(state, STATION_CAP);
    run(state, null, 4 * SETTLE_FRAMES);
    expect(state.blend).toBeLessThan(CAMERA.closeUp.settledBlend);
    stepCloseUp(state, CAP, FRAME_S, false);
    expect(state.cap).toBe(CAP);
  });
});

describe("stepLookNearer", () => {
  it("raises the body on a phone while it is at a station, glides back after, and spares wide screens", () => {
    const phone = solveFitScale(PHONE_ASPECT);
    const state = createCloseUp();
    stepLookNearer(state, true, FRAME_S, false);
    expect(closeUpLookNearerM(phone, state)).toBeGreaterThan(0);
    expect(closeUpLookNearerM(phone, state)).toBeLessThan(CAMERA.closeUp.stationLookNearerM / 10);
    stepLookNearer(state, true, FRAME_S, true);
    expect(closeUpLookNearerM(phone, state)).toBe(CAMERA.closeUp.stationLookNearerM);
    expect(closeUpLookNearerM(solveFitScale(WIDE_ASPECT), state)).toBe(0);
    for (let frame = 0; frame < SETTLE_FRAMES; frame += 1) {
      stepLookNearer(state, false, FRAME_S, false);
    }
    expect(closeUpLookNearerM(phone, state)).toBeCloseTo(0, 4);
  });
});

describe("the visibility limits use the capped scale", () => {
  it("fitScaleInUse is the camera's scale, and the limits derived from it match it", () => {
    const uncapped = solveFitScale(PHONE_ASPECT);
    expect(fitScaleInUse(PHONE_ASPECT)).toBeCloseTo(uncapped, 6);
    for (const cap of [CAP, STATION_CAP]) {
      setCloseUp({ blend: 1, cap });
      const scale = fitScaleInUse(PHONE_ASPECT);
      expect(scale).toBeCloseTo(cap, 6);

      const out = { hideBeyondM: 0, hysteresisM: 0 };
      districtViewFor(scale, out, DISTRICT_SHELL.view);
      expect(out.hideBeyondM).toBeCloseTo(DISTRICT_SHELL.view.hideBeyondM * cap);
      expect(out.hideBeyondM).toBeLessThan(DISTRICT_SHELL.view.hideBeyondM * uncapped);

      const limits = { beyondM: 0, hysteresisM: 0 };
      squareDetailLimits(scale, limits);
      expect(limits.beyondM).toBeCloseTo(SQUARE_DETAIL.far.beyondM * cap);
    }
  });

  it("changes nothing on a wide screen", () => {
    setCloseUp({ blend: 1, cap: STATION_CAP });
    expect(fitScaleInUse(WIDE_ASPECT)).toBe(solveFitScale(WIDE_ASPECT));
  });
});
