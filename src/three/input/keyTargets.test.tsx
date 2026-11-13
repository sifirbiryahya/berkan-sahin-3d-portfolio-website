import { describe, expect, it } from "vitest";

import { letterBlocked } from "./keyTargets";

describe("letterBlocked (WCAG 2.1.4, docs/adr/0019)", () => {
  const button = document.createElement("button");
  const paragraph = document.createElement("p");

  it("blocks a letter on a focused control, and every letter when they are turned off", () => {
    expect(letterBlocked("KeyW", button, true)).toBe(true);
    expect(letterBlocked("KeyW", paragraph, true)).toBe(false);
    expect(letterBlocked("KeyW", paragraph, false)).toBe(true);
  });

  it("never blocks an arrow", () => {
    expect(letterBlocked("ArrowUp", button, false)).toBe(false);
  });
});
