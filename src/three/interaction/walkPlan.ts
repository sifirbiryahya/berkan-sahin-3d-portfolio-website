import type { NavigationState } from "@/store/navigation";
import { CHARACTER } from "@/config/character";
import { DISTRICTS } from "@/config/districts";
import { SPAWN_POINT, WORLD_HOUSES } from "@/config/world";

import type { GroundPoint } from "../navigation/shapes";
import { doorEntryPose } from "./spawn";

/**
 * How the character gets to a place the machine asked for:
 * - `walk`: plan a route to `point` and follow it;
 * - `place`: stand there at once (under reduced motion nothing is walked), facing `yawDeg`;
 * - `none`: the request is not one the bridge plans (a ground click plans itself).
 */
export type WalkPlan =
  | { kind: "walk"; point: GroundPoint }
  | { kind: "place"; point: GroundPoint; yawDeg: number }
  | { kind: "none" };

/** The plan for the current request of the navigation machine. */
export function planWalk(
  navigation: Pick<NavigationState, "destination" | "targetHouseId" | "targetDistrictId">,
  reducedMotion: boolean,
): WalkPlan {
  if (navigation.destination === "house" && navigation.targetHouseId !== null) {
    const id = navigation.targetHouseId;
    if (reducedMotion) {
      const { point, yawDeg } = doorEntryPose(id);
      return { kind: "place", point, yawDeg };
    }
    const { doorApproachPoint } = WORLD_HOUSES[id];
    return { kind: "walk", point: { x: doorApproachPoint.x, z: doorApproachPoint.z } };
  }
  if (navigation.destination === "district" && navigation.targetDistrictId !== null) {
    // Into the district, to where what it holds lies ahead of the camera (docs/adr/0019); placed
    // there under reduced motion, facing away from the camera like at the start.
    const point = { ...DISTRICTS[navigation.targetDistrictId].arrival };
    return reducedMotion
      ? { kind: "place", point, yawDeg: CHARACTER.spawnYawDeg }
      : { kind: "walk", point };
  }
  if (navigation.destination === "home") {
    const point = { x: SPAWN_POINT.x, z: SPAWN_POINT.z };
    return reducedMotion
      ? { kind: "place", point, yawDeg: CHARACTER.spawnYawDeg }
      : { kind: "walk", point };
  }
  return { kind: "none" };
}

/** Did the machine just file a request the bridge has to plan? (Its counter changed.) */
export function hasNewRequest(
  next: Pick<NavigationState, "requestId" | "destination">,
  previous: Pick<NavigationState, "requestId">,
): boolean {
  return (
    next.requestId !== previous.requestId &&
    (next.destination === "house" || next.destination === "home" || next.destination === "district")
  );
}

/**
 * The ground point to plan a walk to when the exit sequence just ended and handed over a queued
 * ground request (the machine goes `exiting` -> `moving`; the point is only in the previous state),
 * or null. Houses and "home" go through `requestId` like any other request.
 */
export function handedOverGroundPoint(
  next: Pick<NavigationState, "phase" | "destination">,
  previous: Pick<NavigationState, "phase" | "queued">,
): GroundPoint | null {
  const { queued } = previous;
  if (previous.phase !== "exiting" || queued === null || queued.kind !== "ground") return null;
  if (next.phase !== "moving" || next.destination !== "ground") return null;
  return { x: queued.x, z: queued.z };
}

/**
 * Must the character be put back in front of the door? After an entry that did not complete (the
 * pushed page never came, the browser went back) the machine is back to idle or walking while the
 * character is hidden in the doorway, or still on its way through the door: it belongs in front of it.
 */
export function mustReturnToDoor(
  next: Pick<NavigationState, "phase">,
  previous: Pick<NavigationState, "phase">,
  hidden: boolean,
): boolean {
  const onTheSquare =
    next.phase === "idle" || next.phase === "moving" || next.phase === "approachingDoor";
  return onTheSquare && (hidden || previous.phase === "entering");
}
