import { TRANSITION } from "@/config/transition";
import { mapHouses, type HouseId } from "@/config/routes";
import { WORLD_HOUSES } from "@/config/world";

import { dollyGoal, type DollyGoal } from "../camera/rigMath";

/**
 * What the door transition asks of the camera right now: how far it has dollied towards a house's
 * door (0..1). One plain mutable object owned by `Experience` (like the player): the driver writes
 * it every frame, the camera rig reads it. Never React state, never the store.
 */
export interface TransitionState {
  dolly: number;
  houseId: HouseId | null;
}

export function createTransitionState(): TransitionState {
  return { dolly: 0, houseId: null };
}

/** The driver's one write (kept out of the component so the hooks lint rules see no mutation). */
export function writeTransition(
  state: TransitionState,
  dolly: number,
  houseId: HouseId | null,
): void {
  state.dolly = dolly;
  state.houseId = houseId;
}

/** Where the dolly of each house ends (derived from the layout once, never typed in). */
export const DOLLY_GOALS: Record<HouseId, DollyGoal> = mapHouses((id) =>
  dollyGoal(WORLD_HOUSES[id].doorPoint, WORLD_HOUSES[id].yawDeg, TRANSITION.dolly),
);
