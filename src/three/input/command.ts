import type { HouseId } from "@/config/routes";
import type { SquareTarget } from "@/config/squareLife";
import { canWalk, type NavigationPhase, type QueuedRequest } from "@/store/navigation";

import type { GroundPoint } from "../navigation/shapes";
import type { PickResult } from "./pickVolumes";

/** What a click or tap asks for. */
export type Command =
  | { kind: "enter"; houseId: HouseId }
  | { kind: "walk"; point: GroundPoint }
  /** Go to a seat, an apparatus or an animal and use it (sit, swing, slide, hang, pet). */
  | { kind: "visit"; target: SquareTarget }
  /** The exit is still running: the request waits in the machine until it ends. */
  | { kind: "queue"; request: QueuedRequest }
  | null;

/**
 * Decides what a pick means right now. A house always means "go in" while the character is free to
 * walk; a point on the ground means "walk there" only when the input allows ground commands (a
 * right click or a tap; a mouse's left click does not). While exiting the same picks are put on
 * hold instead (`queue`, docs/adr/0010); nothing at all while entering or inside.
 */
export function decideCommand(
  result: PickResult | null,
  phase: NavigationPhase,
  allowGround: boolean,
): Command {
  if (result === null) return null;
  if (phase === "exiting") {
    if (result.kind === "house") {
      return { kind: "queue", request: { kind: "house", houseId: result.houseId } };
    }
    // A seat or an animal is only a place on the ground while the exit runs.
    return allowGround
      ? { kind: "queue", request: { kind: "ground", x: result.point.x, z: result.point.z } }
      : null;
  }
  if (!canWalk(phase)) return null;
  if (result.kind === "house") return { kind: "enter", houseId: result.houseId };
  // Like a house, a seat or an animal answers a plain left click too.
  if (result.kind === "target") return { kind: "visit", target: result.target };
  return allowGround ? { kind: "walk", point: result.point } : null;
}

/** What a click means to someone in the middle of something: carry on with it, end it, or nothing. */
export type BusyClick = "act" | "stay" | "leave";

/**
 * A click while driving a bumper car. `onFloor`: it meets the arena's floor (the car goes there);
 * `ownCar`: it hit the car being driven. A house or another thing gets the character off first; bare
 * ground beside the arena does not, since the camera looks down on the arena and a click a little
 * wide of its wall must not end the round ("İn" and Escape do).
 */
export function decideInArena(
  result: PickResult | null,
  onFloor: boolean,
  ownCar: boolean,
): BusyClick {
  if (onFloor) return "act";
  if (result === null || result.kind === "ground" || ownCar) return "stay";
  return "leave";
}

/**
 * A click at the balloon stall: on the board (`onBoard`) it throws a dart. Beside it, it does nothing
 * while a game is on (a dart thrown a little wide must not end it); before the first dart and after
 * the last it is an ordinary click.
 */
export function decideAtStall(onBoard: boolean, playing: boolean): BusyClick {
  if (onBoard) return "act";
  return playing ? "stay" : "leave";
}

/** Does the pointer rest on something it can use (a seat, an animal) while the character is free? */
export function hoversTarget(result: PickResult | null, phase: NavigationPhase): boolean {
  return canWalk(phase) && result !== null && result.kind === "target";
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
