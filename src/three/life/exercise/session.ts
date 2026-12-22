import { MathUtils, Quaternion, Vector3, type Object3D } from "three";

import { CHARACTER } from "@/config/character";
import { GYM_TRANSITION } from "@/config/gym";
import { FULL_TURN } from "@/lib/geometry";

import type { PlayerActivity, PlayerSim } from "../../character/playerSim";
import { turnToward } from "../../movement/steering";
import { exerciseBody, facingOnTheWay, walkedM } from "./body";
import { moveStationParts } from "./parts";
import { exerciseRep } from "./rep";
import { stageAt, walkPlace, type ExerciseStage } from "./stage";

/**
 * One visit to a station, frame by frame: getting on (`taking`), the repetitions, and getting off
 * (`leaving`: the repetition under way is let down to its start, the weight goes back and the way
 * on is played backwards).
 */

export type ExercisingActivity = Extract<PlayerActivity, { kind: "exercising" }>;

/** The cardio's pace: it builds up from standing still and dies away before getting off. */
function stepCycle(activity: ExercisingActivity, dt: number): void {
  const { station } = activity.getting;
  const goal = activity.phase === "repeating" ? 1 : 0;
  const rate = dt / (goal === 1 ? GYM_TRANSITION.paceUpS : GYM_TRANSITION.paceDownS);
  activity.pace = MathUtils.clamp(activity.pace + (goal === 1 ? rate : -rate), 0, 1);
  activity.cycle += (activity.pace * dt * FULL_TURN) / station.repPeriodS;
}

/** Advances the clocks of a visit. Returns false once the character is off the station again. */
function stepClocks(activity: ExercisingActivity, dt: number, reducedMotion: boolean): boolean {
  const { getting, rep } = activity;
  // Reduced motion turned on while getting off: off at once (what was asked for is carried out).
  if (reducedMotion && activity.phase === "leaving") return false;
  if (reducedMotion) {
    // Settled at once, and nothing repeats (turned off again, it starts from the first repetition).
    activity.phase = "repeating";
    activity.clockS = getting.totalS;
    activity.repS = 0;
    activity.cycle = 0;
    exerciseRep(0, getting.station, true, rep);
    return true;
  }
  if (activity.phase === "taking") {
    activity.clockS += dt;
    if (activity.clockS >= getting.totalS) activity.phase = "repeating";
    return true;
  }
  stepCycle(activity, dt);
  if (activity.phase === "repeating") {
    activity.repS += dt;
    exerciseRep(activity.repS, getting.station, false, rep);
    return true;
  }
  if (rep.amount > 0 || activity.pace > 0) {
    rep.amount = Math.max(0, rep.amount - dt / GYM_TRANSITION.finishS);
    return true;
  }
  activity.clockS -= dt * GYM_TRANSITION.leaveRate;
  return activity.clockS > 0;
}

const feet = { x: 0, z: 0, yaw: 0 };

/** How far the body has gone from where its feet stood onto the equipment, 0..1. */
function onEquipment({ kind, t }: ExerciseStage): number {
  if (kind === "walk" || kind === "sit") return 0;
  return kind === "settle" ? MathUtils.smoothstep(t, 0, 1) : 1;
}

/**
 * Puts the body, the follower (the camera goes after it) and the station's parts where the visit
 * has got to.
 */
export function placeExercise(
  sim: PlayerSim,
  activity: ExercisingActivity,
  pivots: ReadonlyMap<string, Object3D>,
  dt: number,
): void {
  const { getting } = activity;
  const { station } = getting;
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  const { mount, follower } = sim;
  const leaving = activity.phase === "leaving";
  stageAt(getting, activity.clockS, activity.stage);
  activity.yaw = turnToward(
    activity.yaw,
    facingOnTheWay(getting, activity.stage, leaving),
    CHARACTER.motion.turn,
    dt,
  );
  activity.amount = activity.rep.amount;
  exerciseBody(getting, activity, activity.yaw, mount.position, mount.quaternion);
  moveStationParts(getting, pivots, activity);
  // The walk's gait goes by the ground covered; on the station the feet are posed outright.
  const walked = walkedM(getting, activity.stage);
  follower.speed = dt > 0 ? Math.abs(walked - activity.walkedM) / dt : 0;
  activity.walkedM = walked;
  // The follower (its mark, the camera) is where the feet are, and over the equipment from then on.
  walkPlace(getting, walked, feet);
  const near = onEquipment(activity.stage);
  follower.x = MathUtils.lerp(feet.x, station.ground.x, near);
  follower.z = MathUtils.lerp(feet.z, station.ground.z, near);
  follower.yaw = activity.yaw;
}

/** One frame of a visit to a station. Returns false once the character is off it. */
export function stepVisit(
  sim: PlayerSim,
  activity: ExercisingActivity,
  pivots: ReadonlyMap<string, Object3D>,
  dt: number,
  reducedMotion: boolean,
): boolean {
  if (!stepClocks(activity, dt, reducedMotion)) return false;
  placeExercise(sim, activity, pivots, dt);
  return true;
}
