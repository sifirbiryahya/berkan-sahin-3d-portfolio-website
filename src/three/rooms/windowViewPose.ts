import { ROOM_WINDOW_VIEW } from "@/config/interiorRooms";
import { ROOM_SHELL } from "@/config/rooms";
import type { HouseId } from "@/config/routes";
import { WORLD_HOUSES } from "@/config/world";
import { degToRad, type Vec3 } from "@/lib/geometry";

export interface WindowViewPose {
  /** Where the cube camera stands in the square's world. */
  position: Vec3;
  /**
   * The turn about the vertical from the room's frame to the world's: a direction seen from the
   * room is that direction turned by this angle in the square (the house's own yaw, radians).
   */
  yawRad: number;
}

/**
 * Where the real view out of a room's window is taken from (docs/adr/0017). The room is its house
 * from the inside: its door wall is the house's front (+z in both frames), so a point of the room
 * maps onto the house's footprint by scaling (the room is roomier than the house, like every
 * interior), then turns and moves with the house. The camera stands `outsideM` outside the wall
 * the window is in, `liftM` above the window's middle. `inward` is the window's facing into the
 * room (in the room's frame).
 */
export function windowViewPose(
  houseId: HouseId,
  window: Vec3,
  inward: { x: number; z: number },
  view: typeof ROOM_WINDOW_VIEW = ROOM_WINDOW_VIEW,
  shell: { width: number; depth: number } = ROOM_SHELL,
): WindowViewPose {
  const house = WORLD_HOUSES[houseId];
  const length = Math.hypot(inward.x, inward.z) || 1;
  const localX =
    (window.x * house.footprint.width) / shell.width - (inward.x / length) * view.outsideM;
  const localZ =
    (window.z * house.footprint.depth) / shell.depth - (inward.z / length) * view.outsideM;
  const yawRad = degToRad(house.yawDeg);
  const cos = Math.cos(yawRad);
  const sin = Math.sin(yawRad);
  // A turn of `yaw` about +y takes local +z to (sin, cos) and local +x to (cos, -sin).
  return {
    position: {
      x: house.position.x + localX * cos + localZ * sin,
      y: house.position.y + window.y + view.liftM,
      z: house.position.z - localX * sin + localZ * cos,
    },
    yawRad,
  };
}
