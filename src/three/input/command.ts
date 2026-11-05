import type { HouseId } from "@/config/routes";
import { canWalk, type NavigationPhase } from "@/store/navigation";

import type { GroundPoint } from "../navigation/shapes";
import type { PickResult } from "./pickVolumes";

/** What a click or tap asks for. */
export type Command =
  { kind: "enter"; houseId: HouseId } | { kind: "walk"; point: GroundPoint } | null;

/**
 * Decides what a pick means right now. A house always means "go in" while the character is free to
 * walk; a point on the ground means "walk there" only when the input allows ground commands (a
 * right click or a tap; a mouse's left click does not); nothing at all while entering, inside or
 * exiting.
 */
export function decideCommand(
  result: PickResult | null,
  phase: NavigationPhase,
  allowGround: boolean,
): Command {
  if (result === null || !canWalk(phase)) return null;
  if (result.kind === "house") return { kind: "enter", houseId: result.houseId };
  return allowGround ? { kind: "walk", point: result.point } : null;
}

/**
 * Which house, if any, the pointer should light up for a pick. Nothing while the character cannot
 * walk (the overlay is up, or the visitor is inside a house).
 */
export function hoverTarget(result: PickResult | null, phase: NavigationPhase): HouseId | null {
  if (!canWalk(phase) || result === null || result.kind !== "house") return null;
  return result.houseId;
}

/**
 * Is this mouse `pointerup` a plain left click that should act? A control-click on macOS is a
 * right click: the browser sends `contextmenu` for it as well, which already gave the command.
 */
export function isPlainLeftClick(event: { button: number; ctrlKey: boolean }): boolean {
  return event.button === 0 && !event.ctrlKey;
}
