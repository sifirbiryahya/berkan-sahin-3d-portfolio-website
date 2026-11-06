import { INTERACTION } from "@/config/interaction";
import type { HouseId } from "@/config/routes";
import { degToRad } from "@/lib/geometry";
import type { NavigationState } from "@/store/navigation";

const { door } = INTERACTION;

/** Phases in which the door of the target house may be open (the exit opens it once it reveals). */
const OPEN_PHASES: readonly NavigationState["phase"][] = ["moving", "approachingDoor", "entering"];

/**
 * Should this house's door be open? Only the house the character heads for, and only once the
 * character is within `openDistanceM` of the door (so it swings open as the character comes up),
 * and it stays open through the approach and the whole entry. On the way out it opens when the
 * exit reveals the square, so the character has a door to come through.
 */
export function wantsDoorOpen(
  navigation: Pick<NavigationState, "phase" | "targetHouseId" | "sequence">,
  houseId: HouseId,
  distanceToDoorM: number,
): boolean {
  if (navigation.targetHouseId !== houseId || distanceToDoorM > door.openDistanceM) return false;
  if (navigation.phase === "exiting") {
    return navigation.sequence?.stage === "waiting" || navigation.sequence?.stage === "reveal";
  }
  return OPEN_PHASES.includes(navigation.phase);
}

/**
 * The state every door must be in while the exit waits for the scene: the target house's door wide
 * open, the others shut, put there at once instead of eased (the exit reveals the square with its
 * door open: eased from shut, the leaf would swing through the lens at the start of the pull-back).
 * `null` when no snap applies.
 */
export function exitDoorSnap(
  navigation: Pick<NavigationState, "phase" | "targetHouseId" | "sequence">,
  houseId: HouseId,
): 0 | 1 | null {
  if (navigation.phase !== "exiting" || navigation.sequence?.stage !== "waiting") return null;
  return navigation.targetHouseId === houseId ? 1 : 0;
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
