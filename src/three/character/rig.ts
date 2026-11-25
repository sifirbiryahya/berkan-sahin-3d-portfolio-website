import { Bone, type Object3D } from "three";

import { ADVENTURER_JOINTS, type JointName } from "@/config/adventurer";

import type { Pose } from "./pose";

/** The adventurer's joints by name: the bones `createAdventurer` made. */
export type AdventurerRig = Record<JointName, Bone>;

/** The joint names as a plain array: the frame loop indexes it (no iterator per frame). */
const JOINT_NAMES: readonly JointName[] = ADVENTURER_JOINTS.map((joint) => joint.name);

/** Finds every joint under `root` (once, on mount); a missing one is an error. The sword joint turns in the order Z, Y, X. */
export function findRig(root: Object3D): AdventurerRig {
  const found: Partial<AdventurerRig> = {};
  for (const { name } of ADVENTURER_JOINTS) {
    const bone = root.getObjectByName(name);
    if (!(bone instanceof Bone)) throw new Error(`The adventurer has no joint "${name}"`);
    found[name] = bone;
  }
  const rig = found as AdventurerRig;
  // The sword pitches first, then yaws and rolls about its own axis (the low seats, `lowSeatSword`).
  rig.sword.rotation.order = "ZYX";
  return rig;
}

/**
 * Turns the bones to a pose and moves the hips by its offset. Writes numbers into the bones that
 * exist; nothing is allocated. The skeleton picks the new matrices up when the frame renders.
 */
export function applyPose(rig: AdventurerRig, pose: Pose): void {
  for (let i = 0; i < JOINT_NAMES.length; i += 1) {
    const name = JOINT_NAMES[i];
    if (name === undefined) continue;
    const rotation = pose[name];
    rig[name].rotation.set(rotation.x, rotation.y, rotation.z);
  }
  const root = ADVENTURER_JOINTS[0].at;
  const offset = pose.hipsOffset;
  rig.hips.position.set(root.x + offset.x, root.y + offset.y, root.z + offset.z);
}
