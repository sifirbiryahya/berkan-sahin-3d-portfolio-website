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

/**
 * Should a click on a house link walk the character instead of following the link? Only a plain
 * primary click, while the 3D scene is running and the character is free to walk. With a modifier
 * key (open in a new tab), a middle click, no WebGL, a failed scene or the entering overlay open,
 * the link stays a link: the 2D menu must always work (docs/PLAN.md section 4.1, point 5).
 */
export function walksInsteadOfFollowing(
  click: ClickShape,
  sceneStatus: SceneStatus,
  phase: NavigationPhase,
): boolean {
  if (click.button !== PRIMARY_BUTTON) return false;
  if (click.ctrlKey || click.metaKey || click.shiftKey || click.altKey) return false;
  return sceneStatus === "ready" && canWalk(phase);
}
