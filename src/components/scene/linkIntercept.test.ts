import { describe, expect, it } from "vitest";

import type { NavigationPhase } from "@/store/navigation";
import type { SceneStatus } from "@/store/scene";

import { walksInsteadOfFollowing, type ClickShape } from "./linkIntercept";

const plain: ClickShape = {
  button: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
};

describe("walksInsteadOfFollowing", () => {
  it("is true for a plain primary click while the scene runs and the character is free", () => {
    for (const phase of ["idle", "moving", "approachingDoor"] as const) {
      expect(walksInsteadOfFollowing(plain, "ready", phase)).toBe(true);
    }
  });

  it("leaves the link alone whenever the scene is not running", () => {
    for (const status of ["unloaded", "loading", "failed", "unsupported"] as const) {
      expect(walksInsteadOfFollowing(plain, status satisfies SceneStatus, "idle")).toBe(false);
    }
  });

  it("leaves the link alone while entering, inside or exiting", () => {
    for (const phase of ["entering", "inside", "exiting"] as const) {
      expect(walksInsteadOfFollowing(plain, "ready", phase satisfies NavigationPhase)).toBe(false);
    }
  });

  it("leaves the link alone for other buttons and for every modifier key", () => {
    expect(walksInsteadOfFollowing({ ...plain, button: 1 }, "ready", "idle")).toBe(false);
    expect(walksInsteadOfFollowing({ ...plain, button: 2 }, "ready", "idle")).toBe(false);
    for (const key of ["ctrlKey", "metaKey", "shiftKey", "altKey"] as const) {
      expect(walksInsteadOfFollowing({ ...plain, [key]: true }, "ready", "idle")).toBe(false);
    }
  });
});
