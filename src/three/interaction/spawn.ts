import { CHARACTER } from "@/config/character";
import type { HouseId } from "@/config/routes";
import { TRANSITION } from "@/config/transition";
import { SPAWN_POINT, WORLD_HOUSES } from "@/config/world";
import { pointAhead } from "@/lib/geometry";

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
 * The doorway: a point just behind the door plane (the wall has no opening, so it is hidden by the
 * wall and the warm light), facing out. The character walks in to it and comes out from it.
 */
export function doorwayPose(houseId: HouseId): { point: GroundPoint; yawDeg: number } {
  const house = WORLD_HOUSES[houseId];
  const inside = pointAhead(house.doorPoint, house.yawDeg, -TRANSITION.doorway.insetM);
  return { point: { x: inside.x, z: inside.z }, yawDeg: house.yawDeg };
}

/**
 * The player at the start of a visit to the square: in the middle of the plaza the first time, in
 * front of the house it last visited when it comes back from an interior page. Mounted in the
 * middle of an exit (the scene was never loaded before), it starts in the doorway, out of sight.
 */
export function createInitialPlayerSim(lastHouseId: HouseId | null, exiting = false): PlayerSim {
  if (lastHouseId === null) return createPlayerSim(SPAWN_POINT, CHARACTER.spawnYawDeg);
  const { point, yawDeg } = exiting ? doorwayPose(lastHouseId) : doorExitPose(lastHouseId);
  const sim = createPlayerSim({ x: point.x, y: 0, z: point.z }, yawDeg);
  sim.hidden = exiting;
  return sim;
}
