import { Euler, Matrix4, Quaternion, Vector3 } from "three";

import { ADVENTURER_JOINTS, type JointName } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import type { Station } from "@/config/gym";
import { ARM_LENGTH_M } from "@/config/park/fit";

import { createPose, createPoseParams, poseAt, type Euler3, type Pose } from "../../character/pose";
import { POSTURE_OF_STATION, stationBody } from "./place";

/**
 * Where the hands are on a station (stage 16D): the body's pose at a point of the repetition
 * (`poseAt`, the same pure function the character is posed with) carried down the arm's joints
 * (hips, torso, upper arm, forearm, the glove at its end) and placed like the mount places the body
 * (`stationBody`). A bar or a pair of dumbbells that follows the hands is moved there; the tests
 * check it against the real skeleton. No allocation per call.
 */

/** A joint's rest place (model space). */
function jointAt(name: JointName): Vector3 {
  const joint = ADVENTURER_JOINTS.find((candidate) => candidate.name === name);
  if (!joint) throw new Error(`The adventurer has no joint "${name}"`);
  return new Vector3(joint.at.x, joint.at.y, joint.at.z);
}

const HIPS = jointAt("hips");
const TORSO = jointAt("torso").sub(HIPS);
const ARM = {
  left: {
    upper: jointAt("upperArmL").sub(jointAt("torso")),
    fore: jointAt("forearmL").sub(jointAt("upperArmL")),
  },
  right: {
    upper: jointAt("upperArmR").sub(jointAt("torso")),
    fore: jointAt("forearmR").sub(jointAt("upperArmR")),
  },
} as const;
/** The glove at the end of the forearm, in the forearm's frame. */
const GLOVE = new Vector3(0, -ARM_LENGTH_M.fore, 0);

const pose: Pose = createPose();
const params = createPoseParams();
const body = new Matrix4();
const chain = new Matrix4();
const step = new Matrix4();
const turn = new Matrix4();
const position = new Vector3();
const quaternion = new Quaternion();
const scale = new Vector3(CHARACTER.scale, CHARACTER.scale, CHARACTER.scale);
const offset = new Vector3();
const euler = new Euler();

/** `chain` = `chain` · translate(`by`) · rotate(`rotation`, XYZ as the bones turn). */
function link(by: Vector3, rotation: Euler3): void {
  step.makeTranslation(by.x, by.y, by.z);
  euler.set(rotation.x, rotation.y, rotation.z);
  turn.makeRotationFromEuler(euler);
  chain.multiply(step).multiply(turn);
}

/** One hand in the world, from the torso's frame (`torsoFrame`) down its arm. */
function hand(
  torsoFrame: Matrix4,
  arm: (typeof ARM)["left"],
  upper: Euler3,
  fore: Euler3,
  out: Vector3,
): Vector3 {
  chain.copy(torsoFrame);
  link(arm.upper, upper);
  link(arm.fore, fore);
  return out.copy(GLOVE).applyMatrix4(chain);
}

const torsoFrame = new Matrix4();

/**
 * Both hands (the gloves) in the world, settled on the station `amount` (0..1) of the way through
 * a repetition: written into `left` and `right`.
 */
export function stationHands(
  station: Station,
  amount: number,
  left: Vector3,
  right: Vector3,
): void {
  params.posture = POSTURE_OF_STATION[station.kind];
  params.postureBlend = 1;
  params.exerciseRep = amount;
  params.mounted = true;
  poseAt(params, pose);
  stationBody(station, amount, position, quaternion);
  body.compose(position, quaternion, scale);
  chain.copy(body);
  offset.set(HIPS.x + pose.hipsOffset.x, HIPS.y + pose.hipsOffset.y, HIPS.z + pose.hipsOffset.z);
  link(offset, pose.hips);
  link(TORSO, pose.torso);
  torsoFrame.copy(chain);
  hand(torsoFrame, ARM.left, pose.upperArmL, pose.forearmL, left);
  hand(torsoFrame, ARM.right, pose.upperArmR, pose.forearmR, right);
}
