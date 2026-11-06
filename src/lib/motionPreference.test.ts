import { describe, expect, it } from "vitest";

import { resolveReducedMotion } from "./motionPreference";

describe("resolveReducedMotion", () => {
  it.each([
    [false, "system", false],
    [true, "system", true],
    [false, "reduce", true],
    [true, "reduce", true],
  ] as const)("os=%s setting=%s -> %s", (os, setting, expected) => {
    expect(resolveReducedMotion({ os, setting })).toBe(expected);
  });
});
