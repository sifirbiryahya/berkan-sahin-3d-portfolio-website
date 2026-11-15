import type { SolidCircle, SolidRect, VehicleWorld } from "./collide";

/**
 * Planning a way round what is in the water (stage 12E, docs/adr/0020): a straight line from a boat
 * to where it is going, and wherever the line runs into a rock, a ship or a pier, a detour round
 * that obstacle's inflated outline (its radius plus the boat's, plus a margin). The search is a
 * few levels deep (each level tries the corners of the obstacle that blocks the line) and keeps the
 * shortest way. It runs once, when a target is set (it may allocate); the autopilot then follows
 * the waypoints it returns frame after frame without allocating.
 */
export interface RoutePoint {
  x: number;
  z: number;
}

export interface RouteOptions {
  /** How far the route keeps from an obstacle's outline (the boat's radius plus a margin). */
  clearanceM: number;
  /** How many levels of detours to try (each may add a waypoint on both sides of the line). */
  maxDetours: number;
  /** The route is cut to this many waypoints. */
  maxWaypoints: number;
}

/** A way that is still blocked is this much longer than it looks (any clear way beats it). */
const BLOCKED_PENALTY_M = 1e6;
/** A corner of an obstacle's outline is left by this much more, so a leg along it does not graze it. */
const CORNER_SLACK_M = 0.1;
/** A segment this short has no direction. */
const MIN_LENGTH = 1e-9;

interface Block {
  kind: "circle" | "rect";
  index: number;
  /** Where along the segment (0..1) it first runs into the obstacle. */
  t: number;
}

interface Plan {
  points: RoutePoint[];
  cost: number;
  clear: boolean;
}

/** Where the segment a-b first meets the circle grown by `reach`, or null (also null when it starts inside). */
function circleHit(
  a: RoutePoint,
  b: RoutePoint,
  circle: SolidCircle,
  reach: number,
): number | null {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const ox = a.x - circle.x;
  const oz = a.z - circle.z;
  if (ox * ox + oz * oz <= reach * reach) return null;
  const length2 = dx * dx + dz * dz;
  if (length2 < MIN_LENGTH) return null;
  const half = ox * dx + oz * dz;
  const discriminant = half * half - length2 * (ox * ox + oz * oz - reach * reach);
  if (discriminant < 0) return null;
  const t = (-half - Math.sqrt(discriminant)) / length2;
  return t >= 0 && t <= 1 ? t : null;
}

/** Where the segment a-b first enters the rectangle grown by `reach`, or null (also null when it starts inside). */
function rectHit(a: RoutePoint, b: RoutePoint, rect: SolidRect, reach: number): number | null {
  const minX = rect.minX - reach;
  const maxX = rect.maxX + reach;
  const minZ = rect.minZ - reach;
  const maxZ = rect.maxZ + reach;
  if (a.x >= minX && a.x <= maxX && a.z >= minZ && a.z <= maxZ) return null;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let near = 0;
  let far = 1;
  for (const [origin, delta, low, high] of [
    [a.x, dx, minX, maxX],
    [a.z, dz, minZ, maxZ],
  ] as const) {
    if (Math.abs(delta) < MIN_LENGTH) {
      if (origin < low || origin > high) return null;
      continue;
    }
    const first = (low - origin) / delta;
    const second = (high - origin) / delta;
    near = Math.max(near, Math.min(first, second));
    far = Math.min(far, Math.max(first, second));
  }
  return near <= far ? near : null;
}

function firstBlock(
  a: RoutePoint,
  b: RoutePoint,
  world: VehicleWorld,
  clearanceM: number,
): Block | null {
  let best: Block | null = null;
  for (let index = 0; index < world.circles.length; index += 1) {
    const circle = world.circles[index];
    if (!circle) continue;
    const t = circleHit(a, b, circle, circle.radius + clearanceM);
    if (t !== null && (best === null || t < best.t)) best = { kind: "circle", index, t };
  }
  for (let index = 0; index < world.rects.length; index += 1) {
    const rect = world.rects[index];
    if (!rect) continue;
    const t = rectHit(a, b, rect, clearanceM);
    if (t !== null && (best === null || t < best.t)) best = { kind: "rect", index, t };
  }
  return best;
}

/** The points a detour round the blocking obstacle may go through. */
function corners(
  a: RoutePoint,
  b: RoutePoint,
  block: Block,
  world: VehicleWorld,
  clearanceM: number,
): RoutePoint[] {
  if (block.kind === "circle") {
    const blocking = world.circles[block.index];
    if (!blocking) return [];
    const circle = enclosingCircle(blocking, world, clearanceM);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < MIN_LENGTH) return [];
    const outline = circle.radius + clearanceM + CORNER_SLACK_M;
    // Either side of the line, level with the circle's centre, far enough out that the legs to and
    // from it (which are not tangents) do not cut the outline.
    const reach =
      outline *
      Math.max(
        legFactor(Math.hypot(a.x - circle.x, a.z - circle.z), outline),
        legFactor(Math.hypot(b.x - circle.x, b.z - circle.z), outline),
      );
    const px = -dz / length;
    const pz = dx / length;
    return [
      { x: circle.x + px * reach, z: circle.z + pz * reach },
      { x: circle.x - px * reach, z: circle.z - pz * reach },
    ];
  }
  const rect = world.rects[block.index];
  if (!rect) return [];
  const reach = clearanceM + CORNER_SLACK_M;
  const points: RoutePoint[] = [];
  // The corners of the blocking rectangle and of the ones that run into its outline (a pier is a
  // deck and a head: going round the deck alone ends inside the head's outline).
  for (const other of world.rects) {
    if (other !== rect && !rectsMeet(rect, other, clearanceM * 2)) continue;
    points.push(
      { x: other.minX - reach, z: other.minZ - reach },
      { x: other.maxX + reach, z: other.minZ - reach },
      { x: other.maxX + reach, z: other.maxZ + reach },
      { x: other.minX - reach, z: other.maxZ + reach },
    );
  }
  return points;
}

/** The most a corner's distance is widened for a leg that starts close to the outline. */
const MAX_LEG_FACTOR = 3;

/**
 * How much farther than `outline` a point level with the centre must lie for the straight leg from
 * a point `distance` from the centre to just miss the outline.
 */
function legFactor(distance: number, outline: number): number {
  if (distance <= outline) return MAX_LEG_FACTOR;
  return Math.min(distance / Math.sqrt(distance * distance - outline * outline), MAX_LEG_FACTOR);
}

/** The most rounds of widening a cluster of rocks (each round takes in the circles that meet it). */
const CLUSTER_ROUNDS = 4;

/**
 * The smallest circle holding `first` and every circle that comes within the boat's way of it (an
 * island and its boulders are one obstacle to go round, not many).
 */
function enclosingCircle(first: SolidCircle, world: VehicleWorld, clearanceM: number): SolidCircle {
  let cluster = first;
  for (let round = 0; round < CLUSTER_ROUNDS; round += 1) {
    let grown = false;
    for (const other of world.circles) {
      const dx = other.x - cluster.x;
      const dz = other.z - cluster.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= cluster.radius + other.radius + clearanceM * 2) continue;
      if (distance + other.radius <= cluster.radius) continue;
      const radius = (distance + cluster.radius + other.radius) / 2;
      const shift = distance > MIN_LENGTH ? (radius - cluster.radius) / distance : 0;
      cluster = { x: cluster.x + dx * shift, z: cluster.z + dz * shift, radius };
      grown = true;
    }
    if (!grown) break;
  }
  return cluster;
}

/** Do the rectangles come within `gap` of each other? */
function rectsMeet(a: SolidRect, b: SolidRect, gap: number): boolean {
  return (
    a.minX - gap < b.maxX && b.minX - gap < a.maxX && a.minZ - gap < b.maxZ && b.minZ - gap < a.maxZ
  );
}

/** Is the point inside the outline of an obstacle grown by `clearanceM` (a waypoint there would be a collision)? */
function insideAnObstacle(point: RoutePoint, world: VehicleWorld, clearanceM: number): boolean {
  for (const circle of world.circles) {
    const reach = circle.radius + clearanceM;
    if ((point.x - circle.x) ** 2 + (point.z - circle.z) ** 2 < reach * reach) return true;
  }
  for (const rect of world.rects) {
    if (
      point.x > rect.minX - clearanceM &&
      point.x < rect.maxX + clearanceM &&
      point.z > rect.minZ - clearanceM &&
      point.z < rect.maxZ + clearanceM
    ) {
      return true;
    }
  }
  return false;
}

function inside(area: SolidRect, point: RoutePoint, margin: number): boolean {
  return (
    point.x >= area.minX + margin &&
    point.x <= area.maxX - margin &&
    point.z >= area.minZ + margin &&
    point.z <= area.maxZ - margin
  );
}

function plan(
  a: RoutePoint,
  b: RoutePoint,
  world: VehicleWorld,
  options: RouteOptions,
  detours: number,
): Plan {
  const direct = Math.hypot(b.x - a.x, b.z - a.z);
  const block = firstBlock(a, b, world, options.clearanceM);
  if (block === null) return { points: [b], cost: direct, clear: true };
  const blocked: Plan = { points: [b], cost: direct + BLOCKED_PENALTY_M, clear: false };
  if (detours <= 0) return blocked;
  let best: Plan = blocked;
  for (const corner of corners(a, b, block, world, options.clearanceM)) {
    if (!inside(world.area, corner, 0)) continue;
    // A corner inside another obstacle's outline is no way round.
    if (insideAnObstacle(corner, world, options.clearanceM)) continue;
    const first = plan(a, corner, world, options, detours - 1);
    const second = plan(corner, b, world, options, detours - 1);
    const candidate: Plan = {
      points: [...first.points, ...second.points],
      cost: first.cost + second.cost,
      clear: first.clear && second.clear,
    };
    if (candidate.cost < best.cost) best = candidate;
  }
  return best;
}

/**
 * The waypoints from `from` to `to` (the last one is `to` itself), going round what is in the way.
 * When no clear way is found within `maxDetours` levels the best try is returned anyway (the boat
 * then bumps its way along; the timeouts of the callers end the trip).
 */
export function planRoute(
  from: RoutePoint,
  to: RoutePoint,
  world: VehicleWorld,
  options: RouteOptions,
): RoutePoint[] {
  const { points } = plan(from, to, world, options, options.maxDetours);
  if (points.length <= options.maxWaypoints) return points;
  // Too long: keep the first legs and go straight for the end.
  return [...points.slice(0, options.maxWaypoints - 1), to];
}

/**
 * `point` moved out of every obstacle (grown by `radiusM`) and into the area, so a target the boat
 * can actually reach: a click on the pier or on a rock lands next to it.
 */
export function freeTarget(point: RoutePoint, world: VehicleWorld, radiusM: number): RoutePoint {
  const out = { x: point.x, z: point.z };
  const area = world.area;
  const clampToArea = () => {
    out.x = Math.min(Math.max(out.x, area.minX + radiusM), area.maxX - radiusM);
    out.z = Math.min(Math.max(out.z, area.minZ + radiusM), area.maxZ - radiusM);
  };
  clampToArea();
  // A push out of one obstacle may land in the next: a few passes settle it.
  const passes = 4;
  for (let pass = 0; pass < passes; pass += 1) {
    for (const circle of world.circles) {
      const dx = out.x - circle.x;
      const dz = out.z - circle.z;
      const reach = circle.radius + radiusM;
      const distance = Math.hypot(dx, dz);
      if (distance >= reach) continue;
      if (distance < MIN_LENGTH) {
        out.x = circle.x + reach;
        continue;
      }
      out.x = circle.x + (dx / distance) * reach;
      out.z = circle.z + (dz / distance) * reach;
    }
    for (const rect of world.rects) {
      const minX = rect.minX - radiusM;
      const maxX = rect.maxX + radiusM;
      const minZ = rect.minZ - radiusM;
      const maxZ = rect.maxZ + radiusM;
      if (out.x <= minX || out.x >= maxX || out.z <= minZ || out.z >= maxZ) continue;
      // Out by the nearest side.
      const left = out.x - minX;
      const right = maxX - out.x;
      const top = out.z - minZ;
      const bottom = maxZ - out.z;
      const least = Math.min(left, right, top, bottom);
      if (least === left) out.x = minX;
      else if (least === right) out.x = maxX;
      else if (least === top) out.z = minZ;
      else out.z = maxZ;
    }
    clampToArea();
  }
  return out;
}
