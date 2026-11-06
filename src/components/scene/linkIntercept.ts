import { canWalk, type NavigationPhase } from "@/store/navigation";
import type { SceneStatus } from "@/store/scene";

/** The parts of a click that decide whether the browser would do something else with it. */
export interface ClickShape {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const PRIMARY_BUTTON = 0;

/** A plain left click: no other button, no modifier (those mean "open it in a new tab" and so on). */
export function isPlainPrimaryClick(click: ClickShape): boolean {
  return (
    click.button === PRIMARY_BUTTON &&
    !click.ctrlKey &&
    !click.metaKey &&
    !click.shiftKey &&
    !click.altKey
  );
}

/**
 * What a click on a link that stands for a house (the bar, the plaques) does:
 * - "walk": the character walks to the door and in (the 3D scene is running and free to walk);
 * - "queue": the exit sequence is still running, so the walk cannot start yet: the machine keeps
 *   the request and starts it when the exit ends (the browser must not follow the link);
 * - "swallow": nothing at all, but the browser must not follow the link either: a transition is
 *   under way, and a second navigation would pre-empt the one the machine pushes;
 * - "follow": an ordinary link (a modifier key, no WebGL, a failed scene): the 2D menu must always
 *   work (docs/PLAN.md section 4.1, point 5).
 */
export type LinkAction = "walk" | "queue" | "swallow" | "follow";

export function houseLinkAction(
  click: ClickShape,
  sceneStatus: SceneStatus,
  phase: NavigationPhase,
): LinkAction {
  if (!isPlainPrimaryClick(click)) return "follow";
  if (sceneStatus !== "ready") return "follow";
  if (canWalk(phase)) return "walk";
  return phase === "exiting" ? "queue" : "swallow";
}

/** What a click on "Meydana Dön" does: start the exit, do nothing, or follow the plain link. */
export type BackAction = "back" | "swallow" | "follow";

export function backLinkAction(
  click: ClickShape,
  sceneStatus: SceneStatus,
  phase: NavigationPhase,
  sequenceRunning: boolean,
): BackAction {
  if (!isPlainPrimaryClick(click)) return "follow";
  if (sceneStatus === "failed" || sceneStatus === "unsupported") return "follow";
  if (phase === "inside" && !sequenceRunning) return "back";
  // Entering, exiting, or the entry still revealing the page: a second click must not navigate.
  return phase === "inside" || phase === "entering" || phase === "exiting" ? "swallow" : "follow";
}
