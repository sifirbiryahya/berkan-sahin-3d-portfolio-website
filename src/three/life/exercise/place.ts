import { Quaternion, Vector3 } from "three";

import { stationPitchDeg, stationRoot, type Station } from "@/config/gym";
import { degToRad } from "@/lib/geometry";

import type { Posture } from "../../character/pose";

/** How the body is held on each kind of station. */
export const POSTURE_OF_STATION: Record<Station["kind"], Posture> = {
  pullup: "pullup",
  benchPress: "benchPress",
  situp: "situp",
  squat: "squat",
  shoulderPress: "shoulderPress",
  lateralRaise: "lateralRaise",
  dumbbellCurl: "dumbbellCurl",
  ezCurl: "ezCurl",
  pecDeck: "pecDeck",
  latPulldown: "latPulldown",
  seatedRow: "seatedRow",
  legPress: "legPress",
  legExtension: "legExtension",
  legCurl: "legCurl",
  treadmill: "treadmill",
  bike: "bike",
};

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const turn = new Quaternion();
const lean = new Quaternion();
/** The frame loop's scratch point: the body's root (no allocation per frame). */
const root = { x: 0, y: 0, z: 0 };

/**
 * Where the body is on a station, `amount` (0..1) of the way through a repetition, settled: its
 * root in the world and its turn (towards the item's yaw, then pitched about its own lateral axis:
 * hung, laid on its back, reclined or upright). Writes into `position` and `quaternion`.
 */
export function stationBody(
  station: Station,
  amount: number,
  position: Vector3,
  quaternion: Quaternion,
): void {
  stationRoot(station, amount, root);
  position.set(root.x, root.y, root.z);
  turn.setFromAxisAngle(Y_AXIS, degToRad(station.item.yawDeg));
  lean.setFromAxisAngle(X_AXIS, degToRad(stationPitchDeg(station)));
  quaternion.multiplyQuaternions(turn, lean);
}
