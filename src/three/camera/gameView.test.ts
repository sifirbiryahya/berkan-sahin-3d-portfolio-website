import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { BALLOON_COUNT } from "@/config/lunapark/balloonRules";
import { BALLOON_CAMERA, BALLOON_WALL, stallPoint } from "@/config/lunapark/balloonStall";

import { balloonMiddle, createBalloonWall } from "../games/balloonWall";
import { gamePose, gameShift, mixPose } from "./gameView";
import type { RigPose } from "./rigMath";

const pose = (): RigPose => ({ position: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 } });

/** Where every balloon is on a screen of this aspect (-1..1 across and up). */
function balloonsOn(aspect: number, heightPx?: number): Vector3[] {
  const { position, lookAt } = gamePose(aspect, pose(), heightPx);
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

  it.each([
    [667, 375],
    [844, 390],
    [640, 400],
  ])("keeps every balloon beside the panel and under the header at %ix%i", (width, height) => {
    const { panelRightPx, narrowPanelPx, header, balloonHalfM } = BALLOON_CAMERA.side;
    const panelLeft = width - panelRightPx - narrowPanelPx;
    const balloons = balloonsOn(width / height, height);
    // Pixels per metre, from two neighbours of a row.
    const [first, second] = balloons;
    if (!first || !second) throw new Error("no balloons");
    const pxPerM = ((second.x - first.x) / 2) * (width / BALLOON_WALL.columnM);
    const halfX = (balloonHalfM.x + BALLOON_WALL.slide.amplitudeM) * pxPerM;
    for (const balloon of balloons) {
      const x = ((balloon.x + 1) / 2) * width;
      const y = ((1 - balloon.y) / 2) * height;
      expect(x - halfX).toBeGreaterThan(0);
      expect(x + halfX).toBeLessThanOrEqual(panelLeft);
      const top = y - balloonHalfM.y * pxPerM;
      const underHeader = x - halfX < header.rightPx && top < header.bottomPx;
      expect(underHeader).toBe(false);
    }
  });

  it.each([
    [1440, 900],
    [390, 844],
    [768, 1024],
    [320, 256],
  ])("leaves the board in the middle where there is room, or none to be had (%ix%i)", (w, h) => {
    expect(gamePose(w / h, pose(), h)).toEqual(gamePose(w / h, pose(), 0));
  });

  it("asks for no shift on a narrow screen", () => {
    expect(gameShift(390, 844, 80)).toEqual({ leftPx: 0, downPx: 0 });
  });

  it("mixes one pose into another", () => {
    const from = pose();
    mixPose(from, { position: { x: 2, y: 4, z: 6 }, lookAt: { x: 1, y: 1, z: 1 } }, 0.5);
    expect(from).toEqual({ position: { x: 1, y: 2, z: 3 }, lookAt: { x: 0.5, y: 0.5, z: 0.5 } });
  });
});
