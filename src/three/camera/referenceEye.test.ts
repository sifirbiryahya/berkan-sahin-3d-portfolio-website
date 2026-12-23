import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";

import { referenceEye, setReferenceEye } from "./referenceEye";

describe("referenceEye", () => {
  it("is the camera itself on a 16:9 screen (scale 1)", () => {
    setReferenceEye({ x: 10, z: 20 }, { x: 10, z: 44 }, 1);
    expect(referenceEye()).toEqual({ x: 10, z: 44, wide: false });
  });

  it("pulls a phone's camera in to where a desktop's would stand", () => {
    setReferenceEye({ x: 10, z: 20 }, { x: 10, z: 20 + 24 * 4 }, 4);
    expect(referenceEye()).toEqual({ x: 10, z: 44, wide: false });
  });

  it("is wide once the camera is far out, and no longer only once it is clearly nearer again", () => {
    const { fromM, hysteresisM } = CAMERA.wideView;
    const wideAt = (awayM: number) => {
      setReferenceEye({ x: 0, z: 0 }, { x: 0, z: awayM }, 4);
      return referenceEye().wide;
    };
    expect(wideAt(fromM - 1)).toBe(false);
    expect(wideAt(fromM + 1)).toBe(true);
    expect(wideAt(fromM - 1)).toBe(true);
    expect(wideAt(fromM - hysteresisM - 1)).toBe(false);
  });
});
