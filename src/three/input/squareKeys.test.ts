import { describe, expect, it } from "vitest";

import {
  cameraForwardYaw,
  createSquareKeys,
  isRunKey,
  releaseSquareKeys,
  screenDirectionOf,
  squareIntent,
  walksWithSquareKeys,
} from "./squareKeys";

describe("the outdoor keys (docs/adr/0019)", () => {
  it("maps W A S D and the arrows to the screen's directions, by key position", () => {
    expect(screenDirectionOf("KeyW")).toBe("up");
    expect(screenDirectionOf("ArrowUp")).toBe("up");
    expect(screenDirectionOf("KeyA")).toBe("left");
    expect(screenDirectionOf("ArrowLeft")).toBe("left");
    expect(screenDirectionOf("KeyS")).toBe("down");
    expect(screenDirectionOf("ArrowRight")).toBe("right");
    expect(screenDirectionOf("KeyQ")).toBeNull();
    expect(isRunKey("ShiftLeft")).toBe(true);
    expect(isRunKey("KeyR")).toBe(false);
  });

  it("turns the held keys into an intent; opposite keys cancel", () => {
    const keys = createSquareKeys();
    expect(walksWithSquareKeys(keys)).toBe(false);
    keys.up = true;
    keys.right = true;
    expect(squareIntent(keys)).toEqual({ forward: 1, strafe: 1 });
    keys.down = true;
    expect(squareIntent(keys)).toEqual({ forward: 0, strafe: 1 });
    releaseSquareKeys(keys);
    expect(walksWithSquareKeys(keys)).toBe(false);
  });

  it("walks north (-z) for 'up' with the camera's fixed angle", () => {
    const yaw = cameraForwardYaw(0);
    expect(Math.sin(yaw)).toBeCloseTo(0, 9);
    expect(Math.cos(yaw)).toBeCloseTo(-1, 9);
  });
});
