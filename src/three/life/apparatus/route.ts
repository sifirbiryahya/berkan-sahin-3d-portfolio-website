import { ROUTE, type ApparatusRouteSpec, type RoutePosture } from "@/config/apparatus";
import { degToRad, type Vec3 } from "@/lib/geometry";
import { ease } from "@/store/sequence";

/**
 * The route of an apparatus as a function of time (stage 12C, docs/adr/0019): the keyframes of its
 * config become stretches, each with a duration from its length and its speeds (a steady speed, or
 * one that changes steadily from the start to the end of the stretch), and `sampleRoute` says where
 * the body is, which way it faces and how it is held at any moment. Pure: no three types, no
 * allocation when a sample is passed in.
 */

export interface RouteStretch {
  from: Vec3;
  to: Vec3;
  length: number;
  startSpeedMps: number;
  endSpeedMps: number;
  /** Seconds the stretch takes, and when (from the start of the route) it begins. */
  durationS: number;
  startS: number;
  posture: RoutePosture;
  /** The facing (radians, 0 = +z) the body has on this stretch. */
  yaw: number;
  /** The lean (radians, positive: the front down) on this stretch: the slope for a seat on a chute. */
  pitch: number;
}

export interface Route {
  start: Vec3;
  stretches: readonly RouteStretch[];
  totalS: number;
  /** The facing at the end (radians). */
  exitYaw: number;
}

export interface RouteSample {
  position: Vec3;
  /** Facing in radians (0 = +z) and the lean (positive: the front down). */
  yaw: number;
  pitch: number;
  posture: RoutePosture;
  /** How fast the body goes along the route right now (m/s). */
  speedMps: number;
  /** The route has been walked to its end. */
  done: boolean;
}

export function createRouteSample(): RouteSample {
  return {
    position: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    posture: "stand",
    speedMps: 0,
    done: false,
  };
}

/** Seconds a stretch takes: a steady speed, or one that changes steadily over its length. */
function durationOf(length: number, startSpeed: number, endSpeed: number): number {
  const mean = (startSpeed + endSpeed) / 2;
  return mean > 0 ? length / mean : 0;
}

export function buildRoute(spec: ApparatusRouteSpec): Route {
  const stretches: RouteStretch[] = [];
  let from = spec.start;
  let startS = 0;
  const exitYaw = degToRad(spec.exitYawDeg);
  let yaw = exitYaw;
  let pitch = 0;
  for (const step of spec.steps) {
    const dx = step.to.x - from.x;
    const dy = step.to.y - from.y;
    const dz = step.to.z - from.z;
    const ground = Math.hypot(dx, dz);
    const length = Math.hypot(ground, dy);
    if (ground > ROUTE.minDirectionM) yaw = Math.atan2(dx, dz);
    pitch = step.followSlope === true ? Math.atan2(-dy, ground) : 0;
    const endSpeedMps = step.endSpeedMps ?? step.speedMps;
    const durationS = durationOf(length, step.speedMps, endSpeedMps);
    stretches.push({
      from,
      to: step.to,
      length,
      startSpeedMps: step.speedMps,
      endSpeedMps,
      durationS,
      startS,
      posture: step.posture,
      yaw,
      pitch,
    });
    startS += durationS;
    from = step.to;
  }
  return { start: spec.start, stretches, totalS: startS, exitYaw };
}

/** The end of the route: where the body stands when it is done. */
export function routeExit(route: Route): Vec3 {
  return route.stretches[route.stretches.length - 1]?.to ?? route.start;
}

const TURN = Math.PI * 2;

/** Mixes two angles along the shorter way round. */
function mixAngle(from: number, to: number, t: number): number {
  const difference = ((((to - from) % TURN) + TURN + Math.PI) % TURN) - Math.PI;
  return from + difference * t;
}

/** Smooth step from 0 to 1. */
function smooth(t: number): number {
  return ease("easeInOutSine", t);
}

/** The distance covered `t` seconds into a stretch (the speed changes steadily over it). */
function distanceAt(stretch: RouteStretch, t: number): number {
  if (stretch.durationS <= 0) return stretch.length;
  const acceleration = (stretch.endSpeedMps - stretch.startSpeedMps) / stretch.durationS;
  return Math.min(stretch.length, stretch.startSpeedMps * t + (acceleration * t * t) / 2);
}

/** The speed `t` seconds into a stretch. */
function speedAt(stretch: RouteStretch, t: number): number {
  if (stretch.durationS <= 0) return stretch.endSpeedMps;
  const acceleration = (stretch.endSpeedMps - stretch.startSpeedMps) / stretch.durationS;
  return stretch.startSpeedMps + acceleration * Math.min(t, stretch.durationS);
}

/**
 * Where the body is `elapsedS` seconds into the route, writing into `out`. Before the start it is
 * at the start; after the end it is at the exit, facing the exit's way, and `done` is true. The
 * facing and the lean turn into each stretch's own over `ROUTE.turnS`.
 */
export function sampleRoute(
  route: Route,
  elapsedS: number,
  out: RouteSample = createRouteSample(),
): RouteSample {
  const { stretches } = route;
  const last = stretches[stretches.length - 1];
  if (!last || elapsedS >= route.totalS) {
    const end = last?.to ?? route.start;
    out.position.x = end.x;
    out.position.y = end.y;
    out.position.z = end.z;
    out.yaw = route.exitYaw;
    out.pitch = 0;
    out.posture = "stand";
    out.speedMps = 0;
    out.done = true;
    return out;
  }
  let index = 0;
  while (index < stretches.length - 1 && elapsedS >= (stretches[index + 1]?.startS ?? Infinity)) {
    index += 1;
  }
  const stretch = stretches[index];
  if (!stretch) return out;
  const t = Math.max(0, elapsedS - stretch.startS);
  const share = stretch.length > 0 ? distanceAt(stretch, t) / stretch.length : 1;
  out.position.x = stretch.from.x + (stretch.to.x - stretch.from.x) * share;
  out.position.y = stretch.from.y + (stretch.to.y - stretch.from.y) * share;
  out.position.z = stretch.from.z + (stretch.to.z - stretch.from.z) * share;
  const before = stretches[index - 1];
  const blend = before ? smooth(t / ROUTE.turnS) : 1;
  out.yaw = before ? mixAngle(before.yaw, stretch.yaw, blend) : stretch.yaw;
  out.pitch = before ? before.pitch + (stretch.pitch - before.pitch) * blend : stretch.pitch;
  out.posture = stretch.posture;
  out.speedMps = speedAt(stretch, t);
  out.done = false;
  return out;
}
