import type { ProjectionScreen, RoomPose } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";
import type { RectWalkArea } from "@/config/navigation";
import { degToRad } from "@/lib/geometry";

import { clamp } from "../camera/rigMath";
import { wallFrame, wallPoint, wallU, wallYawDeg } from "../builders/roomLayout";

const HALF = 2;
const HALF_TURN_DEG = 180;

export interface ReadingShares {
  /** The picture takes at most these shares of the view's width and height. */
  widthShare: number;
  heightShare: number;
}

/**
 * How far from a picture the eye has to stand for the whole picture to fill at most the given
 * shares of a view of `aspect` (width over height) and vertical field of view `fovDeg`.
 */
export function readingDistance(
  size: { width: number; height: number },
  aspect: number,
  fovDeg: number,
  shares: ReadingShares,
): number {
  const halfTan = Math.tan(degToRad(fovDeg) / HALF);
  const forWidth = size.width / (shares.widthShare * HALF * halfTan * aspect);
  const forHeight = size.height / (shares.heightShare * HALF * halfTan);
  return Math.max(forWidth, forHeight);
}

/**
 * Where "go to the projection" walks to (docs/adr/0014): straight in front of the picture, facing
 * it, far enough back for the whole CV to be in view on this screen (a narrow phone stands farther
 * back than a wide monitor), never nearer than the room's own reading spot (`screen.approach`) and
 * never outside the walkable floor.
 */
export function readingPose(
  screen: ProjectionScreen,
  aspect: number,
  fovDeg: number,
  shares: ReadingShares,
  area: RectWalkArea,
): RoomPose {
  const frame = wallFrame(ROOM_SHELL, screen.wall);
  const base = wallPoint(ROOM_SHELL, screen.wall, wallU(ROOM_SHELL, screen.wall, screen.at), 0);
  const own = Math.abs(
    (screen.approach.x - base.x) * frame.normal.x + (screen.approach.z - base.z) * frame.normal.z,
  );
  const distance = Math.max(own, readingDistance(screen, aspect, fovDeg, shares));
  return {
    x: clamp(base.x + frame.normal.x * distance, area.minX, area.maxX),
    z: clamp(base.z + frame.normal.z * distance, area.minZ, area.maxZ),
    // Facing the wall: the opposite of the way the wall faces into the room.
    yawDeg: wallYawDeg(screen.wall) + HALF_TURN_DEG,
  };
}
