import { describe, expect, it } from "vitest";

import { referenceEye, setReferenceEye } from "./referenceEye";

describe("referenceEye", () => {
  it("is the camera itself on a 16:9 screen (scale 1)", () => {
    setReferenceEye({ x: 10, z: 20 }, { x: 10, z: 44 }, 1);
    expect(referenceEye()).toEqual({ x: 10, z: 44 });
  });

  it("pulls a phone's camera in to where a desktop's would stand", () => {
    setReferenceEye({ x: 10, z: 20 }, { x: 10, z: 20 + 24 * 4 }, 4);
    expect(referenceEye()).toEqual({ x: 10, z: 44 });
  });
});
