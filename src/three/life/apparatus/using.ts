import { Quaternion, Vector3 } from "three";

import type { Apparatus } from "@/config/apparatus";
import { CHARACTER } from "@/config/character";
import { PARK_APPARATUS } from "@/config/park";
import type { Vec3 } from "@/lib/geometry";

import type { PlayerSim } from "../../character/playerSim";
import { slideHipHeightM } from "../../character/pose";
import { buildRoute, createRouteSample, routeExit, sampleRoute, type Route } from "./route";

/** An apparatus with its route built (once, when the life of the square is created). */
export interface ApparatusRuntime {
  apparatus: Apparatus;
  route: Route;
  /** Where the body stands when the route is done, and the way it faces. */
  exit: Vec3;
  exitYaw: number;
  /** The steepest lean along the route (radians): a sitter is fully on its seat at that lean. */
  seatPitch: number;
}

export function createApparatusRuntimes(
  list: readonly Apparatus[] = PARK_APPARATUS,
): Map<string, ApparatusRuntime> {
  const runtimes = new Map<string, ApparatusRuntime>();
  for (const apparatus of list) {
    const route = buildRoute(apparatus.route);
    runtimes.set(apparatus.id, {
      apparatus,
      route,
      exit: routeExit(route),
      exitYaw: route.exitYaw,
      seatPitch: Math.max(0, ...route.stretches.map((stretch) => Math.abs(stretch.pitch))),
    });
  }
  return runtimes;
}

const sample = createRouteSample();
const yawTurn = new Quaternion();
const lean = new Quaternion();
const up = new Vector3();
const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);

/**
 * Puts the body where the route says it is `elapsedS` seconds in: writes the mount (the body in the
 * world), the follower (the body's place on the ground, so the camera follows it) and returns the
 * sample. A sitter on a chute leans with the slope, and its seat (not its feet) lies on the surface:
 * the body is lowered along its own up by the height of its hips over its root, in step with the
 * lean (which eases in at the top of the chute and out at its foot, as the sitting pose does), so
 * the straight legs of a body still standing never go through the platform.
 */
export function placeOnRoute(sim: PlayerSim, runtime: ApparatusRuntime, elapsedS: number) {
  sampleRoute(runtime.route, elapsedS, sample);
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  const { position, quaternion } = sim.mount;
  yawTurn.setFromAxisAngle(Y_AXIS, sample.yaw);
  lean.setFromAxisAngle(X_AXIS, sample.pitch);
  quaternion.multiplyQuaternions(yawTurn, lean);
  position.set(sample.position.x, sample.position.y, sample.position.z);
  const seated =
    runtime.seatPitch > 0 ? Math.min(Math.abs(sample.pitch) / runtime.seatPitch, 1) : 0;
  if (seated > 0) {
    up.set(0, 1, 0).applyQuaternion(quaternion);
    position.addScaledVector(up, -slideHipHeightM() * CHARACTER.scale * seated);
  }
  const { follower } = sim;
  follower.x = sample.position.x;
  follower.z = sample.position.z;
  follower.yaw = sample.yaw;
  // Walking on the platform or at the foot of the ladder it walks; held on a ladder or a bar, it does not.
  follower.speed = sample.posture === "stand" ? sample.speedMps : 0;
  return sample;
}
