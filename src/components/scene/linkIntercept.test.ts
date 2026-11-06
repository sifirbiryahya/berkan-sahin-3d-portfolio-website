import { describe, expect, it } from "vitest";

import { NAVIGATION_PHASES, type NavigationPhase } from "@/store/navigation";
import type { SceneStatus } from "@/store/scene";

import {
  backLinkAction,
  houseLinkAction,
  isPlainPrimaryClick,
  type ClickShape,
} from "./linkIntercept";

const plain: ClickShape = {
  button: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
};
const STATUSES: SceneStatus[] = ["unloaded", "loading", "ready", "failed", "unsupported"];

describe("isPlainPrimaryClick", () => {
  it("is the left button with no modifier key", () => {
    expect(isPlainPrimaryClick(plain)).toBe(true);
    expect(isPlainPrimaryClick({ ...plain, button: 1 })).toBe(false);
    expect(isPlainPrimaryClick({ ...plain, button: 2 })).toBe(false);
    for (const key of ["ctrlKey", "metaKey", "shiftKey", "altKey"] as const) {
      expect(isPlainPrimaryClick({ ...plain, [key]: true })).toBe(false);
    }
  });
});

describe("houseLinkAction (the bar and the plaques)", () => {
  it("walks while the scene runs and the character is free", () => {
    for (const phase of ["idle", "moving", "approachingDoor"] as const) {
      expect(houseLinkAction(plain, "ready", phase)).toBe("walk");
    }
  });

  it("swallows the click while the door is being entered or inside, so Next does not navigate behind it", () => {
    for (const phase of ["entering", "inside"] as const) {
      expect(houseLinkAction(plain, "ready", phase)).toBe("swallow");
    }
  });

  it("queues the click during the exit (the walk starts when it ends); Next still does not navigate", () => {
    expect(houseLinkAction(plain, "ready", "exiting")).toBe("queue");
    // Only a plain click on a running scene queues: the rest stay ordinary links.
    expect(houseLinkAction({ ...plain, shiftKey: true }, "ready", "exiting")).toBe("follow");
    expect(houseLinkAction(plain, "failed", "exiting")).toBe("follow");
  });

  it("is an ordinary link whenever the scene is not running", () => {
    for (const status of STATUSES.filter((candidate) => candidate !== "ready")) {
      for (const phase of NAVIGATION_PHASES) {
        expect(houseLinkAction(plain, status, phase)).toBe("follow");
      }
    }
  });

  it("is an ordinary link for another button or a modifier key, in every phase", () => {
    for (const phase of NAVIGATION_PHASES) {
      expect(houseLinkAction({ ...plain, ctrlKey: true }, "ready", phase)).toBe("follow");
      expect(houseLinkAction({ ...plain, button: 1 }, "ready", phase)).toBe("follow");
    }
  });
});

describe("backLinkAction ('Meydana Dön')", () => {
  it("starts the exit from an interior page, whether or not the 3D scene was ever loaded", () => {
    for (const status of ["unloaded", "loading", "ready"] as const) {
      expect(backLinkAction(plain, status, "inside", false)).toBe("back");
    }
  });

  it("swallows the click while the entry reveals the page, or while entering or exiting", () => {
    expect(backLinkAction(plain, "ready", "inside", true)).toBe("swallow");
    expect(backLinkAction(plain, "ready", "entering", true)).toBe("swallow");
    expect(backLinkAction(plain, "ready", "exiting", true)).toBe("swallow");
  });

  it("is an ordinary link without a working scene, with a modifier key, or on the square", () => {
    expect(backLinkAction(plain, "failed", "inside", false)).toBe("follow");
    expect(backLinkAction(plain, "unsupported", "inside", false)).toBe("follow");
    expect(backLinkAction({ ...plain, metaKey: true }, "ready", "inside", false)).toBe("follow");
    for (const phase of [
      "idle",
      "moving",
      "approachingDoor",
    ] as const satisfies readonly NavigationPhase[]) {
      expect(backLinkAction(plain, "ready", phase, false)).toBe("follow");
    }
  });
});
