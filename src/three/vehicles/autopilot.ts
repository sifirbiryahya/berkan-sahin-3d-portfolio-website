import { AUTOPILOT } from "@/config/pier/boat";
import type { VehicleParams } from "@/config/vehicleTypes";

import type { VehicleState, VehicleWorld } from "./collide";
import { freeTarget, planRoute, type RoutePoint } from "./route";
import { topSpeed, type VehicleInput } from "./vehicleSim";

/**
 * The autopilot (stage 12E, docs/adr/0020): it drives a vehicle to a point (a click or tap on the
 * water, or the mooring on the way back). `driveTo` plans the way once, round what is in the sea
 * (`route.ts`); `autopilotInput` is then asked every frame for the input that follows it: towards the
 * next waypoint, at the speed it can still stop from over the rest of the way, so it slows down on
 * the last stretch and stops within `AUTOPILOT.arriveM` (or the option's) of the target. Pure; the per-frame call allocates nothing.
 */
export interface Autopilot {
  /** It is driving: a route is being followed. */
  active: boolean;
  /** The waypoints, the last one is the target. */
  route: readonly RoutePoint[];
  /** Index of the waypoint being driven to. */
  next: number;
  /** Driven with the boost (the way back to the mooring). */
  boost: boolean;
  /** Done when this close to the target. */
  arriveM: number;
  /** The last route ran to its end (the target was reached); cleared by the next `driveTo`. */
  arrived: boolean;
}

export function createAutopilot(): Autopilot {
  return {
    active: false,
    route: [],
    next: 0,
    boost: false,
    arriveM: AUTOPILOT.arriveM,
    arrived: false,
  };
}

export interface DriveOptions {
  boost?: boolean;
  /** A point to pass on the way (the approach to the mooring) before the target. */
  via?: RoutePoint;
  /** Done when this close to the target (default `AUTOPILOT.arriveM`). */
  arriveM?: number;
  /** The vehicle's radius: the target is moved out of what it would hit. */
  radiusM: number;
}

/** Plans the way from `from` to `to` and starts following it. */
export function driveTo(
  pilot: Autopilot,
  from: RoutePoint,
  to: RoutePoint,
  world: VehicleWorld,
  options: DriveOptions,
): void {
  const routeOptions = {
    clearanceM: options.radiusM + AUTOPILOT.detourMarginM,
    maxDetours: AUTOPILOT.maxDetours,
    maxWaypoints: AUTOPILOT.maxWaypoints,
  };
  // The mooring is the target as it is; a click is moved out of the rocks and piers first.
  const target = options.via
    ? to
    : freeTarget(to, world, options.radiusM + AUTOPILOT.detourMarginM);
  const route = options.via
    ? [...planRoute(from, options.via, world, routeOptions), target]
    : planRoute(from, target, world, routeOptions);
  pilot.route = route;
  pilot.next = 0;
  pilot.active = route.length > 0;
  pilot.boost = options.boost ?? false;
  pilot.arriveM = options.arriveM ?? AUTOPILOT.arriveM;
  pilot.arrived = false;
}

export function stopAutopilot(pilot: Autopilot): void {
  pilot.active = false;
  pilot.route = [];
  pilot.next = 0;
}

/** The target of the route being followed, or null. */
export function autopilotTarget(pilot: Autopilot): RoutePoint | null {
  return pilot.active ? (pilot.route[pilot.route.length - 1] ?? null) : null;
}

const ZERO = 0;

/** The way left to drive: to the next waypoint, then along the rest of the route. */
function remainingM(pilot: Autopilot, state: VehicleState): number {
  let total = 0;
  let x = state.x;
  let z = state.z;
  for (let i = pilot.next; i < pilot.route.length; i += 1) {
    const point = pilot.route[i];
    if (!point) break;
    total += Math.hypot(point.x - x, point.z - z);
    x = point.x;
    z = point.z;
  }
  return total;
}

/**
 * What the autopilot asks for this frame, written into `out`. Returns false (and writes no
 * throttle) once the target is reached or when it is not driving.
 */
export function autopilotInput(
  pilot: Autopilot,
  state: VehicleState,
  out: VehicleInput,
  params: VehicleParams,
): boolean {
  out.headingX = ZERO;
  out.headingZ = ZERO;
  out.throttle = ZERO;
  out.boost = false;
  if (!pilot.active) return false;
  const last = pilot.route.length - 1;
  // An intermediate waypoint that is reached moves on to the next one.
  while (pilot.next < last) {
    const waypoint = pilot.route[pilot.next];
    if (!waypoint) break;
    if (Math.hypot(waypoint.x - state.x, waypoint.z - state.z) > AUTOPILOT.waypointReachM) break;
    pilot.next += 1;
  }
  const target = pilot.route[pilot.next];
  if (!target) {
    pilot.active = false;
    return false;
  }
  const dx = target.x - state.x;
  const dz = target.z - state.z;
  if (pilot.next >= last && Math.hypot(dx, dz) <= pilot.arriveM) {
    pilot.active = false;
    pilot.arrived = true;
    return false;
  }
  // The speed it can stop from over what is left (v^2 = 2 a d), as a share of the top speed.
  const stoppable = Math.sqrt(
    2 * params.brakeMps2 * AUTOPILOT.brakeShare * remainingM(pilot, state),
  );
  out.headingX = dx;
  out.headingZ = dz;
  out.throttle = Math.min(
    1,
    Math.max(AUTOPILOT.minThrottle, stoppable / topSpeed(params, pilot.boost)),
  );
  out.boost = pilot.boost;
  return true;
}
