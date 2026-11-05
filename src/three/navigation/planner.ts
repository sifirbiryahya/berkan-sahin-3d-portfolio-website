import { findCellPath } from "./astar";
import { cellCenter, colOf, isFree, rowOf, type NavGrid } from "./grid";
import { smoothPath } from "./smooth";
import { nearestWalkable } from "./snap";
import type { GroundPoint } from "./shapes";

export interface Route {
  /** The legs to walk, from the exact start to `target`. At least two points. */
  waypoints: GroundPoint[];
  /** Where the route ends: the clicked point, or the nearest place that can be reached. */
  target: GroundPoint;
  /** False when `target` had to be moved because the click was blocked or cut off. */
  exact: boolean;
}

/** Two waypoints closer than this are one point. */
const SAME_POINT_M = 1e-6;

function distance(a: GroundPoint, b: GroundPoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Plans a walk: snaps the goal to a walkable place, finds a grid path with A*, then pulls the string
 * tight so the legs run straight between the obstacle corners. The route starts at the exact
 * position `from` (not at a cell centre), so a new route can begin mid-stride without a jump.
 * Returns null only if the grid has no free cell at all.
 */
export function planRoute(grid: NavGrid, from: GroundPoint, to: GroundPoint): Route | null {
  const goal = nearestWalkable(grid, to);
  const origin = nearestWalkable(grid, from);
  if (goal === null || origin === null) return null;

  const path = findCellPath(grid, origin.cell, goal.cell);
  if (path === null) return null;

  const fromIsFree = isFree(grid, colOf(grid, from.x), rowOf(grid, from.z));
  // The exact start replaces the start cell's centre, unless the start itself was blocked.
  const inner = path.cells.slice(fromIsFree ? 1 : 0, -1).map((cell) => cellCenter(grid, cell));
  // A route always has at least its start cell; a goal that cannot be reached ends where it got.
  const lastCell = path.cells[path.cells.length - 1] ?? origin.cell;
  const end = path.reachedGoal ? goal.point : cellCenter(grid, lastCell);

  const raw: GroundPoint[] = [from, ...inner, end];
  const waypoints = smoothPath(grid, raw).filter(
    (point, index, all) => index === 0 || distance(point, all[index - 1] ?? point) > SAME_POINT_M,
  );
  if (waypoints.length < 2) waypoints.push(end);
  return { waypoints, target: end, exact: path.reachedGoal && !goal.snapped };
}
