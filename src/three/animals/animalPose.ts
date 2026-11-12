import {
  ANIMAL_BEHAVIOUR,
  ANIMAL_BODIES,
  ANIMAL_JOINT_NAMES,
  type AnimalJoint,
  type AnimalKind,
} from "@/config/animals";
import { degToRad } from "@/lib/geometry";

import type { AnimalActivity } from "./animalBrain";

/**
 * The pose of an animal: an Euler rotation (x, y, z radians) per joint, and how far the body sits
 * below (or above) its rest height. Pure: `targetPose` says where the joints should be for an
 * activity, `easePose` moves the shown pose towards it, smoothly, so activities blend.
 *
 * Conventions (bone space, the animal faces +z): rotation x > 0 swings a hanging leg backwards and
 * tips the body's nose down; rotation y > 0 turns towards +x (the animal's left).
 */

export interface JointAngles {
  x: number;
  y: number;
  z: number;
}

export interface AnimalPose {
  joints: Record<AnimalJoint, JointAngles>;
  /** Metres added to the body's rest height. */
  lift: number;
}

const rest = (): JointAngles => ({ x: 0, y: 0, z: 0 });

export function createPose(): AnimalPose {
  return {
    joints: {
      body: rest(),
      head: rest(),
      tail1: rest(),
      tail2: rest(),
      legFL: rest(),
      legFR: rest(),
      legBL: rest(),
      legBR: rest(),
    },
    lift: 0,
  };
}

/** Angles of the poses, in degrees (shared by both kinds; the leg length scales the drops). */
const POSE = {
  idle: { headLookDeg: 18, headLookSpeed: 0.45, tailSwayDeg: 14, tailSwaySpeed: 1.4 },
  walk: { bobShare: 0.04, headNodDeg: 4 },
  run: { bodyRockDeg: 6, bobShare: 0.08 },
  sit: { bodyDeg: -24, frontLegDeg: 24, hindLegDeg: -66, dropShare: 0.4, tailDeg: 55 },
  lie: { dropShare: 0.82, frontLegDeg: -80, hindLegDeg: 80, headDeg: 6, tailCurlDeg: 70 },
  sniff: { headDeg: 34, bodyDeg: 7, headSweepDeg: 12, headSweepSpeed: 2.2 },
  wag: { deg: 32, speed: 12 },
} as const;

const HALF_TURN = Math.PI;

function set(angles: JointAngles, x: number, y = 0, z = 0): void {
  angles.x = x;
  angles.y = y;
  angles.z = z;
}

export interface PoseInput {
  kind: AnimalKind;
  activity: AnimalActivity;
  /** Ground speed now (m/s): a resting dog that still slides to a stop keeps its legs moving. */
  speed: number;
  /** Metres walked in total (the leg cycle follows the distance, so paws do not slide). */
  walked: number;
  /** Seconds of the scene clock (idle motion). */
  time: number;
  /** The tail wags (a dog that follows or is petted). */
  wagging: boolean;
}

/** The pose an activity asks for, written into `out`. */
export function targetPose(input: PoseInput, out: AnimalPose): AnimalPose {
  const { kind, activity, walked, time, speed } = input;
  const { joints } = out;
  const legM = ANIMAL_BODIES[kind].legM;
  for (const name of ANIMAL_JOINT_NAMES) set(joints[name], 0);
  out.lift = 0;

  // The tail always lives a little.
  const sway = degToRad(POSE.idle.tailSwayDeg) * Math.sin(time * POSE.idle.tailSwaySpeed);
  set(joints.tail1, 0, sway);
  set(joints.tail2, 0, sway / 2);

  const moving = speed > 0 && (activity === "walk" || activity === "run" || activity === "follow");
  if (moving) {
    const gait = activity === "run" ? ANIMAL_BEHAVIOUR[kind].run : ANIMAL_BEHAVIOUR[kind].walk;
    const phase = (walked / gait.strideM) * Math.PI * 2;
    const swing = degToRad(gait.legSwingDeg);
    if (activity === "run") {
      // A bound: both front legs together, both hind legs together.
      const front = -Math.sin(phase) * swing;
      const hind = -Math.sin(phase + HALF_TURN) * swing;
      set(joints.legFL, front);
      set(joints.legFR, front);
      set(joints.legBL, hind);
      set(joints.legBR, hind);
      set(joints.body, degToRad(POSE.run.bodyRockDeg) * Math.sin(phase));
      out.lift = Math.abs(Math.sin(phase)) * POSE.run.bobShare * legM;
    } else {
      // A trot: diagonal pairs move together.
      const a = -Math.sin(phase) * swing;
      const b = -Math.sin(phase + HALF_TURN) * swing;
      set(joints.legFL, a);
      set(joints.legBR, a);
      set(joints.legFR, b);
      set(joints.legBL, b);
      set(joints.head, degToRad(POSE.walk.headNodDeg) * Math.sin(phase * 2));
      out.lift = Math.abs(Math.sin(phase)) * POSE.walk.bobShare * legM;
    }
  } else if (activity === "sit") {
    const { sit } = POSE;
    set(joints.body, degToRad(sit.bodyDeg));
    set(joints.legFL, degToRad(sit.frontLegDeg));
    set(joints.legFR, degToRad(sit.frontLegDeg));
    set(joints.legBL, degToRad(sit.hindLegDeg));
    set(joints.legBR, degToRad(sit.hindLegDeg));
    set(joints.tail1, degToRad(sit.tailDeg), sway);
    out.lift = -sit.dropShare * legM;
  } else if (activity === "lie") {
    const { lie } = POSE;
    set(joints.legFL, degToRad(lie.frontLegDeg));
    set(joints.legFR, degToRad(lie.frontLegDeg));
    set(joints.legBL, degToRad(lie.hindLegDeg));
    set(joints.legBR, degToRad(lie.hindLegDeg));
    set(joints.head, degToRad(lie.headDeg));
    set(joints.tail1, 0, degToRad(lie.tailCurlDeg));
    set(joints.tail2, 0, degToRad(lie.tailCurlDeg));
    out.lift = -lie.dropShare * legM;
  } else if (activity === "sniff") {
    const { sniff } = POSE;
    const sweep = degToRad(sniff.headSweepDeg) * Math.sin(time * sniff.headSweepSpeed);
    set(joints.head, degToRad(sniff.headDeg), sweep);
    set(joints.body, degToRad(sniff.bodyDeg));
  } else {
    // Standing: the head looks round now and then.
    const look = degToRad(POSE.idle.headLookDeg) * Math.sin(time * POSE.idle.headLookSpeed);
    set(joints.head, 0, look);
  }

  if (input.wagging) {
    const wag = degToRad(POSE.wag.deg) * Math.sin(time * POSE.wag.speed);
    set(joints.tail1, joints.tail1.x, wag);
    set(joints.tail2, joints.tail2.x, wag);
  }
  return out;
}

/**
 * Move `shown` towards `target` with exponential smoothing at `ratePerS` (Infinity: jump). The
 * angles are small (well inside half a turn), so plain blending needs no wrap-around.
 */
export function easePose(
  shown: AnimalPose,
  target: AnimalPose,
  ratePerS: number,
  dt: number,
): void {
  const k = Number.isFinite(ratePerS) ? 1 - Math.exp(-ratePerS * dt) : 1;
  for (const name of ANIMAL_JOINT_NAMES) {
    const from = shown.joints[name];
    const to = target.joints[name];
    from.x += (to.x - from.x) * k;
    from.y += (to.y - from.y) * k;
    from.z += (to.z - from.z) * k;
  }
  shown.lift += (target.lift - shown.lift) * k;
}
