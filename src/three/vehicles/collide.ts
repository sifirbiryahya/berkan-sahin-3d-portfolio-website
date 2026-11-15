import { angleDifference, wrapAngle } from "../movement/steering";

/**
 * What a vehicle bumps into (stage 12E, docs/adr/0020): circles (rocks, ships), axis-aligned
 * rectangles (a pier, a shallow) and the box of the area it may drive in. Plain data, no three.js:
 * the sea's numbers come from `config/pier/boat.ts`, the bumper cars' from their own config.
 */
export interface SolidCircle {
  x: number;
  z: number;
  radius: number;
}

export interface SolidRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface VehicleWorld {
  /** The vehicle's centre stays this far (its radius) inside this box. */
  area: SolidRect;
  circles: readonly SolidCircle[];
  rects: readonly SolidRect[];
}

/** The motion state of a vehicle: where it is, which way it points and how fast it goes that way. */
export interface VehicleState {
  x: number;
  z: number;
  /** Radians, 0 = +z, positive towards +x (the follower's convention). */
  yaw: number;
  /** Metres per second along the heading; never negative (a boat does not reverse). */
  speed: number;
}

/** Below this the vehicle counts as standing still after a bump. */
const STILL_SPEED_MPS = 1e-3;
/** A push direction shorter than this is no direction (the vehicle's centre is on the obstacle's). */
const MIN_DISTANCE = 1e-9;

/** The velocity of a vehicle, written to `out`'s fields (module scratch: nothing is allocated). */
const velocity = { x: 0, z: 0 };

/** Pushes the vehicle out along the normal `(nx, nz)` and reflects what goes into it, softly. */
function bounce(
  state: VehicleState,
  nx: number,
  nz: number,
  pushed: { x: number; z: number },
  restitution: number,
): void {
  state.x = pushed.x;
  state.z = pushed.z;
  const into = velocity.x * nx + velocity.z * nz;
  if (into >= 0) return;
  // The part of the velocity that goes into the obstacle turns round (less `restitution` of it comes
  // back); the part along it stays, so a glancing blow slides.
  velocity.x -= (1 + restitution) * into * nx;
  velocity.z -= (1 + restitution) * into * nz;
}

const pushPoint = { x: 0, z: 0 };

function collideCircle(
  state: VehicleState,
  radius: number,
  circle: SolidCircle,
  restitution: number,
): boolean {
  const dx = state.x - circle.x;
  const dz = state.z - circle.z;
  const reach = radius + circle.radius;
  const distance = Math.hypot(dx, dz);
  if (distance >= reach) return false;
  // Dead centre: push back the way it came.
  const nx = distance > MIN_DISTANCE ? dx / distance : -Math.sin(state.yaw);
  const nz = distance > MIN_DISTANCE ? dz / distance : -Math.cos(state.yaw);
  pushPoint.x = circle.x + nx * reach;
  pushPoint.z = circle.z + nz * reach;
  bounce(state, nx, nz, pushPoint, restitution);
  return true;
}

function collideRect(
  state: VehicleState,
  radius: number,
  rect: SolidRect,
  restitution: number,
): boolean {
  const nearestX = Math.min(Math.max(state.x, rect.minX), rect.maxX);
  const nearestZ = Math.min(Math.max(state.z, rect.minZ), rect.maxZ);
  const dx = state.x - nearestX;
  const dz = state.z - nearestZ;
  const distance = Math.hypot(dx, dz);
  if (distance >= radius) return false;
  if (distance > MIN_DISTANCE) {
    const nx = dx / distance;
    const nz = dz / distance;
    pushPoint.x = nearestX + nx * radius;
    pushPoint.z = nearestZ + nz * radius;
    bounce(state, nx, nz, pushPoint, restitution);
    return true;
  }
  // The centre is inside the rectangle: out by the nearest side.
  const left = state.x - rect.minX;
  const right = rect.maxX - state.x;
  const top = state.z - rect.minZ;
  const bottom = rect.maxZ - state.z;
  const least = Math.min(left, right, top, bottom);
  let nx = 0;
  let nz = 0;
  if (least === left) {
    nx = -1;
    pushPoint.x = rect.minX - radius;
    pushPoint.z = state.z;
  } else if (least === right) {
    nx = 1;
    pushPoint.x = rect.maxX + radius;
    pushPoint.z = state.z;
  } else if (least === top) {
    nz = -1;
    pushPoint.x = state.x;
    pushPoint.z = rect.minZ - radius;
  } else {
    nz = 1;
    pushPoint.x = state.x;
    pushPoint.z = rect.maxZ + radius;
  }
  bounce(state, nx, nz, pushPoint, restitution);
  return true;
}

/** Keeps the vehicle inside the area: each side it would leave is a wall facing in. */
function collideArea(
  state: VehicleState,
  radius: number,
  area: SolidRect,
  restitution: number,
): boolean {
  let hit = false;
  const minX = area.minX + radius;
  const maxX = area.maxX - radius;
  const minZ = area.minZ + radius;
  const maxZ = area.maxZ - radius;
  if (state.x < minX) {
    pushPoint.x = minX;
    pushPoint.z = state.z;
    bounce(state, 1, 0, pushPoint, restitution);
    hit = true;
  } else if (state.x > maxX) {
    pushPoint.x = maxX;
    pushPoint.z = state.z;
    bounce(state, -1, 0, pushPoint, restitution);
    hit = true;
  }
  if (state.z < minZ) {
    pushPoint.x = state.x;
    pushPoint.z = minZ;
    bounce(state, 0, 1, pushPoint, restitution);
    hit = true;
  } else if (state.z > maxZ) {
    pushPoint.x = state.x;
    pushPoint.z = maxZ;
    bounce(state, 0, -1, pushPoint, restitution);
    hit = true;
  }
  return hit;
}

/**
 * Pushes a vehicle (a circle of `radius`) out of everything it overlaps and bounces it: the part of
 * its velocity that goes into the obstacle turns round, softened by `restitution` (0: it stops dead
 * against it, 1: a perfect bounce); the part along the obstacle stays, so it slides along a wall.
 * The heading follows the new velocity, but never by more than `maxTurnRad` in one bump. A vehicle
 * cannot reverse: when the new velocity points against its heading (a head-on hit), only the part
 * across the heading is kept (it slides along the obstacle, its heading turning towards that), and
 * with none (dead on) it stops pointing the same way. So it never spins half a turn in a frame.
 * Returns whether anything was hit. Nothing is allocated.
 */
export function collideVehicle(
  state: VehicleState,
  radius: number,
  world: VehicleWorld,
  restitution: number,
  maxTurnRad: number,
): boolean {
  const headingX = Math.sin(state.yaw);
  const headingZ = Math.cos(state.yaw);
  velocity.x = Math.sin(state.yaw) * state.speed;
  velocity.z = Math.cos(state.yaw) * state.speed;
  let hit = collideArea(state, radius, world.area, restitution);
  for (const circle of world.circles) {
    if (collideCircle(state, radius, circle, restitution)) hit = true;
  }
  for (const rect of world.rects) {
    if (collideRect(state, radius, rect, restitution)) hit = true;
  }
  if (!hit) return false;
  // The sides of the area last: a push out of a rock may have pushed it over an edge.
  collideArea(state, radius, world.area, restitution);
  const along = velocity.x * headingX + velocity.z * headingZ;
  if (along < 0) {
    // Thrown back against its heading: the part along the heading is dropped.
    velocity.x -= along * headingX;
    velocity.z -= along * headingZ;
  }
  const kept = Math.hypot(velocity.x, velocity.z);
  if (kept < STILL_SPEED_MPS) {
    state.speed = 0;
    return true;
  }
  const toVelocity = angleDifference(state.yaw, Math.atan2(velocity.x, velocity.z));
  const turn = Math.min(Math.max(toVelocity, -maxTurnRad), maxTurnRad);
  state.yaw = wrapAngle(state.yaw + turn);
  // Only the part of the velocity along the new heading is kept.
  state.speed = kept * Math.cos(toVelocity - turn);
  return true;
}
