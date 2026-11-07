import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";

import { ZoomControl, clampZoom, pinchDistance, wheelPixels, zoomDistance } from "./zoomControl";

const START = CAMERA.distance.default;

describe("zoomDistance", () => {
  it("zooms by the configured step per wheel notch", () => {
    expect(zoomDistance(START, 1)).toBeCloseTo(START + CAMERA.wheelZoomStep);
    expect(zoomDistance(START, -2)).toBeCloseTo(START - 2 * CAMERA.wheelZoomStep);
  });

  it("never leaves the allowed range", () => {
    expect(zoomDistance(CAMERA.distance.max, 100)).toBe(CAMERA.distance.max);
    expect(zoomDistance(CAMERA.distance.min, -100)).toBe(CAMERA.distance.min);
  });
});

describe("wheelPixels", () => {
  it("passes pixel deltas through and scales lines and pages to pixels", () => {
    expect(wheelPixels(100, 0)).toBe(100);
    expect(wheelPixels(3, 1)).toBe(3 * CAMERA.wheelLinePixels);
    expect(wheelPixels(1, 2)).toBe(CAMERA.wheelPagePixels);
    expect(wheelPixels(-120, 0)).toBe(-120);
  });
});

describe("pinchDistance", () => {
  it("spreading the fingers brings the camera closer, closing them pushes it away", () => {
    expect(pinchDistance(30, 100, 200)).toBeCloseTo(15);
    expect(pinchDistance(20, 100, 50)).toBeCloseTo(40);
    expect(pinchDistance(20, 100, 100)).toBeCloseTo(20);
  });

  it("stays inside the zoom limits", () => {
    expect(pinchDistance(20, 100, 10_000)).toBe(CAMERA.distance.min);
    expect(pinchDistance(30, 100, 1)).toBe(CAMERA.distance.max);
  });

  it("does not explode from a tiny start span", () => {
    expect(pinchDistance(20, 1, 10)).toBeCloseTo(
      clampZoom((20 * CAMERA.pinch.minStartDistancePx) / 10),
    );
  });
});

describe("ZoomControl", () => {
  it("starts at the default distance and keeps a start inside the limits", () => {
    expect(new ZoomControl().goal).toBe(START);
    expect(new ZoomControl(1000).goal).toBe(CAMERA.distance.max);
  });

  it("adds up small wheel deltas into notches", () => {
    const control = new ZoomControl(START);
    for (let i = 0; i < 4; i += 1) control.wheel(CAMERA.wheelPixelsPerNotch / 4, 0);
    expect(control.goal).toBeCloseTo(START + CAMERA.wheelZoomStep);
    control.wheel(-CAMERA.wheelPixelsPerNotch * 2, 0);
    expect(control.goal).toBeCloseTo(START - CAMERA.wheelZoomStep);
  });

  it("pinches with two fingers from the goal they had, and ends when one lifts", () => {
    const control = new ZoomControl(30);
    control.pointerDown(1, 100, 100);
    expect(control.pinching).toBe(false);
    control.pointerDown(2, 200, 100);
    expect(control.pinching).toBe(true);
    control.pointerMove(2, 300, 100);
    expect(control.goal).toBeCloseTo(15);
    control.pointerMove(1, 0, 100);
    expect(control.goal).toBeCloseTo(CAMERA.distance.min);

    control.pointerUp(2);
    expect(control.pinching).toBe(false);
    const kept = control.goal;
    control.pointerMove(1, 50, 100);
    expect(control.goal).toBe(kept);
  });

  it("lets the first finger lift first: the second one is then the lone finger", () => {
    const control = new ZoomControl(30);
    control.pointerDown(1, 100, 100);
    control.pointerDown(2, 200, 100);
    control.pointerMove(2, 150, 100);
    const after = control.goal;
    expect(after).toBeGreaterThan(30);
    control.pointerUp(1);
    expect(control.pinching).toBe(false);
    // A new finger makes a pinch that starts from the goal as it is.
    control.pointerDown(3, 250, 100);
    expect(control.pinching).toBe(true);
    control.pointerMove(3, 250, 100);
    expect(control.goal).toBeCloseTo(after);
  });

  it("ignores a third finger and fingers it does not know", () => {
    const control = new ZoomControl(30);
    control.pointerDown(1, 0, 0);
    control.pointerDown(2, 100, 0);
    control.pointerDown(3, 500, 500);
    control.pointerMove(3, 900, 900);
    control.pointerUp(3);
    expect(control.pinching).toBe(true);
    expect(control.goal).toBe(30);
    control.pointerUp(9);
    expect(control.pinching).toBe(true);
  });

  it("forgets every finger on reset, and a lone finger moving does nothing", () => {
    const control = new ZoomControl(30);
    control.pointerMove(1, 5, 5);
    control.pointerUp(1);
    control.pointerDown(1, 0, 0);
    control.pointerMove(1, 100, 0);
    expect(control.goal).toBe(30);
    control.pointerDown(2, 100, 0);
    control.reset();
    expect(control.pinching).toBe(false);
  });

  it("a primary pointer down forgets a stale finger (a lost pointerup), so the next pinch works", () => {
    const control = new ZoomControl(30);
    control.pointerDown(1, 100, 100, true);
    // The pointerup of finger 1 never arrived. A new gesture starts with another primary pointer.
    control.pointerDown(7, 100, 100, true);
    expect(control.pinching).toBe(false);
    control.pointerDown(8, 200, 100);
    expect(control.pinching).toBe(true);
    control.pointerMove(8, 300, 100);
    expect(control.goal).toBeCloseTo(15);
  });

  it("without the primary flag a second down is the second finger of a pinch", () => {
    const control = new ZoomControl(30);
    control.pointerDown(1, 100, 100, true);
    control.pointerDown(2, 200, 100, false);
    expect(control.pinching).toBe(true);
  });
});
