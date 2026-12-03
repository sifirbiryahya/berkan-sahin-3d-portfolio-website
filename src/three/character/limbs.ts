import { ADVENTURER_LEG } from "@/config/adventurer";

/** How far below the hip the ankle is, for a thigh angle and the knee's bend. */
export function legReach(thighX: number, kneeX: number): number {
  return ADVENTURER_LEG.thighM * Math.cos(thighX) + ADVENTURER_LEG.shinM * Math.cos(thighX + kneeX);
}

/** How far in front of the hip the ankle is (negative thigh angles swing it forwards). */
export function legForward(thighX: number, kneeX: number): number {
  return -(
    ADVENTURER_LEG.thighM * Math.sin(thighX) +
    ADVENTURER_LEG.shinM * Math.sin(thighX + kneeX)
  );
}
