import { Euler, Matrix4, Quaternion, Vector3 } from "three";

import { ADVENTURER_JOINTS, type JointName } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import type { Station } from "@/config/gym";
import { ARM_LENGTH_M } from "@/config/park/fit";

import { createPose, createPoseParams, poseAt, type Euler3, type Pose } from "../../character/pose";
import { POSTURE_OF_STATION, stationBody } from "./place";

/**
 * Where the hands are on a station (stage 16D): a pose of the body carried down the arm's joints
 * (hips, torso, upper arm, forearm, the glove at its end) and placed like the mount places the body.
 * A bar or a pair of dumbbells that follows the hands is moved there; the tests check it against
 * the real skeleton. No allocation per call.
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

const settledPose: Pose = createPose();
const params = createPoseParams();
const chain = new Matrix4();
const step = new Matrix4();
const turn = new Matrix4();
const position = new Vector3();
const quaternion = new Quaternion();
const scale = new Vector3(CHARACTER.scale, CHARACTER.scale, CHARACTER.scale);
const offset = new Vector3();
const euler = new Euler();
const torsoFrame = new Matrix4();

/** `chain` = `chain` · translate(`by`) · rotate(`rotation`, XYZ as the bones turn). */
function link(by: Vector3, rotation: Euler3): void {
  step.makeTranslation(by.x, by.y, by.z);
  euler.set(rotation.x, rotation.y, rotation.z);
  turn.makeRotationFromEuler(euler);
  chain.multiply(step).multiply(turn);
}

/** One hand in the world, from the torso's frame down its arm. */
function hand(arm: (typeof ARM)["left"], upper: Euler3, fore: Euler3, out: Vector3): Vector3 {
  chain.copy(torsoFrame);
  link(arm.upper, upper);
  link(arm.fore, fore);
  return out.copy(GLOVE).applyMatrix4(chain);
}

/** The torso's frame in the world, for a posed body whose root is at `at`, turned by `facing`. */
function torsoOf(pose: Pose, at: Vector3, facing: Quaternion): Matrix4 {
  chain.compose(at, facing, scale);
  offset.set(HIPS.x + pose.hipsOffset.x, HIPS.y + pose.hipsOffset.y, HIPS.z + pose.hipsOffset.z);
  link(offset, pose.hips);
  link(TORSO, pose.torso);
  return torsoFrame.copy(chain);
}

/** Both hands (the gloves) of a posed body in the world: written into `left` and `right`. */
export function handsOf(
  pose: Pose,
  at: Vector3,
  facing: Quaternion,
  left: Vector3,
  right: Vector3,
): void {
  torsoOf(pose, at, facing);
  hand(ARM.left, pose.upperArmL, pose.forearmL, left);
  hand(ARM.right, pose.upperArmR, pose.forearmR, right);
}

/** Turns a point of the world into one seen from the left shoulder, in the torso's frame (model metres). */
export function pointFromShoulder(
  pose: Pose,
  at: Vector3,
  facing: Quaternion,
  point: Vector3,
): Vector3 {
  return point.applyMatrix4(torsoOf(pose, at, facing).invert()).sub(ARM.left.upper);
}

/**
 * Both hands in the world, on the station `amount` (0..1) of the way through a repetition: written
 * into `left` and `right`.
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
  poseAt(params, settledPose);
  stationBody(station, amount, position, quaternion);
  handsOf(settledPose, position, quaternion, left, right);
}
