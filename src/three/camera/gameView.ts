import {
  BALLOON_CAMERA,
  BALLOON_LEFT_X,
  BALLOON_WALL,
  stallPoint,
} from "@/config/lunapark/balloonStall";
import { BALLOON_RULES } from "@/config/lunapark/balloonRules";
import { CAMERA } from "@/config/camera";
import { degToRad, type Vec3 } from "@/lib/geometry";

import type { RigPose } from "./rigMath";

/** Half the width of the hanging balloons as they slide, and how high the top row reaches. */
const BALLOONS = {
  halfWidthM: -BALLOON_LEFT_X + BALLOON_WALL.slide.amplitudeM + BALLOON_CAMERA.side.balloonHalfM.x,
  topY:
    BALLOON_WALL.bottomY +
    (BALLOON_RULES.rows - 1) * BALLOON_WALL.rowM +
    BALLOON_WALL.balloon.middleM +
    BALLOON_CAMERA.side.balloonHalfM.y,
} as const;

/** How far (CSS pixels) the board moves left and down from the middle of the screen. */
export interface GameShift {
  leftPx: number;
  downPx: number;
}

/**
 * The shift that keeps the balloons clear of the page's panels on a wide, low screen: left of the
 * game's panel, and under the brand panel where they would reach it. `pxPerM` is how large a metre
 * of the board is drawn.
 */
export function gameShift(widthPx: number, heightPx: number, pxPerM: number): GameShift {
  const { side, lookAt } = BALLOON_CAMERA;
  if (widthPx / heightPx < side.minAspect) return { leftPx: 0, downPx: 0 };
  const low = heightPx >= side.lowFromPx && heightPx <= side.lowToPx;
  const panelLeft = widthPx - side.panelRightPx - (low ? side.narrowPanelPx : side.panelPx);
  const half = BALLOONS.halfWidthM * pxPerM;
  const left = widthPx / 2 - half;
  const overlap = widthPx / 2 + half + side.gapPx - panelLeft;
  const leftPx = Math.max(0, Math.min(overlap, left - side.gapPx));
  const top = heightPx / 2 - (BALLOONS.topY - lookAt.y) * pxPerM;
  const underHeader = left - leftPx < side.header.rightPx + side.gapPx;
  const downPx = underHeader ? Math.max(0, side.header.bottomPx + side.gapPx - top) : 0;
  return { leftPx, downPx };
}

/** The height of the canvas (it covers the window); undefined without a window (tests). */
function windowHeight(): number | undefined {
  return typeof window === "undefined" ? undefined : window.innerHeight;
}

/**
 * The camera of the balloon game (stage 18): in front of the stall, as far as the whole board needs on
 * this screen (`aspect`: width over height). On a tall screen it looks lower, so the board stands in
 * the upper half, over the game's panel and buttons. On a wide, low one (`heightPx`) it moves aside,
 * so the board stands beside them (`gameShift`). Written into `out`.
 */
export function gamePose(aspect: number, out: RigPose, heightPx = windowHeight()): RigPose {
  const { eye, minDistanceM, halfWidthM, lookAt, tallBelowAspect } = BALLOON_CAMERA;
  const halfHeight = Math.tan(degToRad(CAMERA.fovDeg) / 2);
  const distance = Math.max(minDistanceM, halfWidthM / (halfHeight * aspect));
  let aside = 0;
  let up = 0;
  if (heightPx !== undefined && heightPx > 0) {
    // The balloons hang a little in front of the point looked at.
    const pxPerM = heightPx / (2 * halfHeight * (distance - (BALLOON_WALL.z - lookAt.z)));
    const shift = gameShift(aspect * heightPx, heightPx, pxPerM);
    // The camera goes right and up, so the board goes left and down on the screen.
    aside = shift.leftPx / pxPerM;
    up = shift.downPx / pxPerM;
  }
  const y = aspect < tallBelowAspect ? lookAt.tallY : lookAt.y;
  stallPoint(eye.x + aside, eye.y + up, lookAt.z + distance, out.position);
  stallPoint(lookAt.x + aside, y + up, lookAt.z, out.lookAt);
  return out;
}

function mixInto(from: Vec3, to: Vec3, share: number): void {
  from.x += (to.x - from.x) * share;
  from.y += (to.y - from.y) * share;
  from.z += (to.z - from.z) * share;
}

/** Moves `pose` a share (0..1) of the way to `goal`. */
export function mixPose(pose: RigPose, goal: RigPose, share: number): void {
  mixInto(pose.position, goal.position, share);
  mixInto(pose.lookAt, goal.lookAt, share);
}
