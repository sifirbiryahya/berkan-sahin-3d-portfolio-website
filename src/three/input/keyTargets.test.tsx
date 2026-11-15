import { describe, expect, it } from "vitest";

import { STAND_UP_ATTRIBUTE } from "@/config/usables";

import { letterBlocked } from "./keyTargets";

describe("letterBlocked (WCAG 2.1.4, docs/adr/0019)", () => {
  const button = document.createElement("button");
  const paragraph = document.createElement("p");

  it("blocks a letter on a focused control, and every letter when they are turned off", () => {
    expect(letterBlocked("KeyW", button, true)).toBe(true);
    expect(letterBlocked("KeyW", paragraph, true)).toBe(false);
    expect(letterBlocked("KeyW", paragraph, false)).toBe(true);
  });

  it("lets the letters steer the boat from the stand-up button (İn), only while driving", () => {
    const panel = document.createElement("div");
    panel.setAttribute(STAND_UP_ATTRIBUTE, "");
    const leave = document.createElement("button");
    panel.append(leave);
    expect(letterBlocked("KeyW", leave, true, true)).toBe(false);
    expect(letterBlocked("KeyW", leave, true, false)).toBe(true);
    expect(letterBlocked("KeyW", button, true, true)).toBe(true);
    expect(letterBlocked("KeyW", leave, false, true)).toBe(true);
  });

  it("never blocks an arrow", () => {
    expect(letterBlocked("ArrowUp", button, false)).toBe(false);
  });
});
