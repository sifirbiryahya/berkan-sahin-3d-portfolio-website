import { CHARACTER } from "@/config/character";
import type { HouseId } from "@/config/routes";
import { SPAWN_POINT, WORLD_HOUSES } from "@/config/world";

import { createPlayerSim, type PlayerSim } from "../character/playerSim";
import type { GroundPoint } from "../navigation/shapes";

const HALF_TURN_DEG = 180;

/** Where the character stands when it comes out of a house: in front of its door, facing the plaza. */
export function doorExitPose(houseId: HouseId): { point: GroundPoint; yawDeg: number } {
  const house = WORLD_HOUSES[houseId];
  return {
    point: { x: house.doorApproachPoint.x, z: house.doorApproachPoint.z },
    yawDeg: house.yawDeg,
  };
}

/** Where the character stands when it has walked up to a door: in front of it, facing the door. */
export function doorEntryPose(houseId: HouseId): { point: GroundPoint; yawDeg: number } {
  const { point, yawDeg } = doorExitPose(houseId);
  return { point, yawDeg: yawDeg + HALF_TURN_DEG };
}

/**
 * The player at the start of a visit to the square: in the middle of the plaza the first time, in
 * front of the house it last visited when it comes back from an interior page.
 */
export function createInitialPlayerSim(lastHouseId: HouseId | null): PlayerSim {
  if (lastHouseId === null) return createPlayerSim(SPAWN_POINT, CHARACTER.spawnYawDeg);
  const { point, yawDeg } = doorExitPose(lastHouseId);
  return createPlayerSim({ x: point.x, y: 0, z: point.z }, yawDeg);
}
