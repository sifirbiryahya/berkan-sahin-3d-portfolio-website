import { Quaternion, Vector3, type Object3D } from "three";

import { SEATING } from "@/config/squareLife";
import {
  BENCH_BAR_REST,
  benchBarAt,
  stationPitchDeg,
  stationRoot,
  type Station,
} from "@/config/gym";
import { degToRad } from "@/lib/geometry";

import type { PlayerSim } from "../../character/playerSim";
import type { Posture } from "../../character/pose";
import { settleMount } from "../settle";

/** How the body is held on each kind of station. */
export const POSTURE_OF_STATION: Record<Station["kind"], Posture> = {
  pullup: "pullup",
  benchPress: "benchPress",
  situp: "situp",
};

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const turn = new Quaternion();
const lean = new Quaternion();
/** The frame loop's scratch points: the body's root and the barbell (no allocation per frame). */
const root = { x: 0, y: 0, z: 0 };
const bar = { x: 0, y: 0, z: 0 };

/**
 * Puts the body where the station holds it, `amount` (0..1) of the way through a repetition: writes
 * the mount (the body in the world: hung from the bar, or laid on its back on the bench, turned the
 * way the equipment faces) and keeps the follower at the middle of the equipment (the camera
 * follows it; the hanging body rises and moves back by the arms' shortening, which would shake it).
 * Over the first `SEATING.sitDownS` the body slides and turns there from where it stood (`from`).
 */
export function placeOnStation(
  sim: PlayerSim,
  station: Station,
  amount: number,
  from: { x: number; z: number; yaw: number },
  elapsedS: number,
): void {
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  const { position, quaternion } = sim.mount;
  stationRoot(station, amount, root);
  position.set(root.x, root.y, root.z);
  // Turned about the vertical, then laid back about the body's own lateral axis.
  turn.setFromAxisAngle(Y_AXIS, degToRad(station.item.yawDeg));
  lean.setFromAxisAngle(X_AXIS, degToRad(stationPitchDeg(station)));
  quaternion.multiplyQuaternions(turn, lean);
  settleMount(sim.mount, from, elapsedS);
  const { follower } = sim;
  follower.x = station.ground.x;
  follower.z = station.ground.z;
  follower.yaw = degToRad(station.item.yawDeg);
  follower.speed = 0;
}

/**
 * The barbell goes with the hands once the body has settled (before that it rests on its hooks),
 * `amount` of the way through a repetition.
 */
export function carryBarbell(pivot: Object3D, amount: number, elapsedS: number): void {
  const at = elapsedS >= SEATING.sitDownS ? benchBarAt(amount, bar) : BENCH_BAR_REST;
  pivot.position.set(at.x, at.y, at.z);
}
