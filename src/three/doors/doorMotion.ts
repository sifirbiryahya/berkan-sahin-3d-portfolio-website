import { INTERACTION } from "@/config/interaction";
import type { HouseId } from "@/config/routes";
import { degToRad } from "@/lib/geometry";
import type { NavigationState } from "@/store/navigation";

const { door } = INTERACTION;

/** Phases in which the door of the target house may be open. */
const OPEN_PHASES: readonly NavigationState["phase"][] = ["moving", "approachingDoor", "entering"];

/**
 * Should this house's door be open? Only the house the character heads for, and only once the
 * character is within `openDistanceM` of the door (so it swings open as the character comes up),
 * and it stays open through the approach and the entering overlay.
 */
export function wantsDoorOpen(
  navigation: Pick<NavigationState, "phase" | "targetHouseId">,
  houseId: HouseId,
  distanceToDoorM: number,
): boolean {
  return (
    navigation.targetHouseId === houseId &&
    OPEN_PHASES.includes(navigation.phase) &&
    distanceToDoorM <= door.openDistanceM
  );
}

/**
 * One step of the opening (0 = shut, 1 = wide open) towards its target: exponential easing, the
 * same speed at any frame rate. Snaps to the target under reduced motion, and to exactly shut once
 * the door is nearly there, open or shut (so a settled door costs nothing).
 */
export function easeOpening(
  opening: number,
  target: 0 | 1,
  deltaS: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion || opening === target) return target;
  const next = target + (opening - target) * Math.exp(-door.easeRate * deltaS);
  return Math.abs(next - target) < door.closedBelow ? target : next;
}

/**
 * The leaf's rotation about its hinge for an opening. Negative: the free edge swings out towards the
 * plaza. (The wall has no opening, so a leaf swinging in would vanish behind the glowing quad.)
 */
export function doorAngleRad(opening: number): number {
  return -degToRad(door.openAngleDeg) * opening;
}

/** Is the door open far enough for the character to walk in? */
export function isDoorOpen(opening: number): boolean {
  return opening >= door.openedAt;
}
