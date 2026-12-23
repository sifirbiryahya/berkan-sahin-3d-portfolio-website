import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { BALLOON_COUNT } from "@/config/lunapark/balloonRules";
import { stallPoint } from "@/config/lunapark/balloonStall";

import { balloonMiddle, createBalloonWall } from "../games/balloonWall";
import { gamePose, mixPose } from "./gameView";
import type { RigPose } from "./rigMath";

const pose = (): RigPose => ({ position: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } });

/** Where every balloon is on a screen of this aspect (-1..1 across and up). */
function balloonsOn(aspect: number): Vector3[] {
  const { position, lookAt } = gamePose(aspect, pose());
  const camera = new PerspectiveCamera(CAMERA.fovDeg, aspect, CAMERA.near, CAMERA.far);
  camera.position.set(position.x, position.y, position.z);
  camera.lookAt(lookAt.x, lookAt.y, lookAt.z);
  camera.updateMatrixWorld();
  const wall = createBalloonWall();
  return Array.from({ length: BALLOON_COUNT }, (_, index) => {
    const at = balloonMiddle(index, wall, { x: 0, y: 0, z: 0 });
    stallPoint(at.x, at.y, at.z, at);
    return new Vector3(at.x, at.y, at.z).project(camera);
  });
}

describe("the balloon game's camera", () => {
  it.each([1440 / 900, 768 / 1024, 390 / 844, 844 / 390])(
    "shows every balloon on a screen of aspect %f",
    (aspect) => {
      for (const { x, y, z } of balloonsOn(aspect)) {
        expect(Math.abs(x)).toBeLessThan(0.95);
        expect(Math.abs(y)).toBeLessThan(0.95);
        expect(z).toBeLessThan(1);
      }
    },
  );

  it("keeps the board in the upper half of a phone's screen", () => {
    for (const { y } of balloonsOn(390 / 844)) expect(y).toBeGreaterThan(-0.05);
  });

  it("mixes one pose into another", () => {
    const from = pose();
    mixPose(from, { position: { x: 2, y: 4, z: 6 }, lookAt: { x: 1, y: 1, z: 1 } }, 0.5);
    expect(from).toEqual({ position: { x: 1, y: 2, z: 3 }, lookAt: { x: 0.5, y: 0.5, z: 0.5 } });
  });
});
