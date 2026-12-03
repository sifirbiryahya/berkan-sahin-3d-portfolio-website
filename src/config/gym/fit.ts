import { degToRad, type Vec3 } from "@/lib/geometry";

import { ADVENTURER_JOINTS } from "../adventurer";
import { CHARACTER } from "../character";
import { ARM_LENGTH_M, HIPS_Y_M, SHOULDER_Y_M } from "../park/fit";
import { PULLUP, SITUP, SITUP_DECLINE_RAD } from "./equipment";
import { GYM_PLATFORM } from "./layout";
import {
  GYM_MODEL_FIT,
  GYM_MODEL_SCALE,
  gymMachine,
  machinePoint,
  type ModelPoint,
} from "./machines";
import type { Station } from "./stations";

/**
 * The gym's equipment measured against the drawn character (stage 12D; stage 16D made it data
 * driven): where the hands hold, how high the benches and seats are and where the body's root is
 * for each station, derived from the adventurer's own joints, the pose angles of
 * `CHARACTER.pose.postures`, the baked models' measured points (`GYM_MODEL_FIT`) and the 1.3 times
 * scale it is drawn at. The poses and the builders read the same numbers, so a bar, a seat and a
 * hand never drift apart (unit-tested against the real skeleton in `src/three/life/exercise`).
 * Lengths are drawn size (metres); `*Model` ones are model space (before the scale).
 */

const SCALE = CHARACTER.scale;
const POSE = CHARACTER.pose.postures;

/** An angle that changes over a repetition: its value at the start and at the hardest point. */
export interface RepRange {
  rest: number;
  peak: number;
}

/** The value of a range `amount` (0..1) of the way through a repetition. */
export function mixRep(range: RepRange, amount: number): number {
  return range.rest + (range.peak - range.rest) * amount;
}

/**
 * The hip axis to the surface of the back, model space: the coat's tail is the deepest part of the
 * body lying down. The body lies on its back with this much between the axis of its joints and the
 * pad.
 */
export const BACK_DEPTH_MODEL_M = 0.165;

/**
 * Seated on a machine the hips joint lies this far over the seat's top (drawn metres): the thighs'
 * underside then rests on it, as on the square's benches.
 */
export const SEAT_HIP_LIFT_M = 0.03;

/** The ankle above the sole (the foot joint's height), model space. */
export const ANKLE_MODEL_M = ((): number => {
  const ankle = ADVENTURER_JOINTS.find((joint) => joint.name === "footL");
  if (!ankle) throw new Error("The adventurer has no joint footL");
  return ankle.at.y;
})();

/**
 * Where a hand holds, model space, for an arm raised by `upperArmDeg` and bent by `forearmDeg` more
 * (the same angles the pose uses, the arm not spread sideways): `y` up the body from the root, `z`
 * in front of it.
 */
export function handModel(
  upperArmDeg: number,
  forearmDeg: number,
  out: { y: number; z: number } = { y: 0, z: 0 },
): { y: number; z: number } {
  const upper = degToRad(upperArmDeg);
  const net = degToRad(upperArmDeg + forearmDeg);
  out.y = SHOULDER_Y_M - ARM_LENGTH_M.upper * Math.cos(upper) - ARM_LENGTH_M.fore * Math.cos(net);
  out.z = -ARM_LENGTH_M.upper * Math.sin(upper) - ARM_LENGTH_M.fore * Math.sin(net);
  return out;
}

/** Scratch for the frame loop's hand positions (the functions below fill it, then copy out). */
const handScratch = { y: 0, z: 0 };

/** Where the hands are `amount` of the way through a pull-up, drawn size: up and in front of the root. */
export function pullupHand(
  amount: number,
  out: { up: number; forward: number } = { up: 0, forward: 0 },
): { up: number; forward: number } {
  const hand = handModel(
    mixRep(POSE.pullup.upperArmDeg, amount),
    mixRep(POSE.pullup.forearmDeg, amount),
    handScratch,
  );
  out.up = hand.y * SCALE;
  out.forward = hand.z * SCALE;
  return out;
}

const PULLUP_REST_HAND = pullupHand(0);

/** The pull-up bar in its item's frame: how high, and how far in front of where the body hangs at rest. */
export const PULLUP_BAR = {
  y: PULLUP_REST_HAND.up + PULLUP.hangClearanceM,
  z: PULLUP_REST_HAND.forward,
} as const;

/**
 * A model point of a machine in its item's frame (drawn metres, on the floor it stands on): the
 * stations' seats, hooks and bars.
 */
export function machineLocal(machineId: string, point: ModelPoint): Vec3 {
  const local = machinePoint(gymMachine(machineId), point);
  return { x: local.x, y: local.y + GYM_PLATFORM.lift, z: local.z };
}

/** The bench press's model and its station (the weight bench, `GYM_MODEL_FIT.weightBench`). */
const WEIGHT_BENCH = GYM_MODEL_FIT.weightBench;

/** Height of the bench press pad's top (the weight bench's pad, drawn, on the platform). */
export const BENCH_PAD_TOP_M = WEIGHT_BENCH.padTopY * GYM_MODEL_SCALE + GYM_PLATFORM.lift;

/** The bench's pad in its item's frame: its ends along z (the head end first) and its width. */
export const BENCH_PAD = ((): { from: number; to: number; width: number } => {
  const head = machineLocal("bench-press", { x: WEIGHT_BENCH.pad.toX, y: 0, z: 0 });
  const foot = machineLocal("bench-press", { x: WEIGHT_BENCH.pad.fromX, y: 0, z: 0 });
  return {
    from: Math.min(head.z, foot.z),
    to: Math.max(head.z, foot.z),
    width: WEIGHT_BENCH.pad.halfWidthZ * 2 * GYM_MODEL_SCALE,
  };
})();

/**
 * The weight bench's uprights in the bench press's item frame: their inner faces across (x, each
 * side) and their span along z (towards the head).
 */
export const BENCH_UPRIGHTS = ((): { innerX: number; nearZ: number; farZ: number } => {
  const near = machineLocal("bench-press", { x: WEIGHT_BENCH.uprights.fromX, y: 0, z: 0 });
  const far = machineLocal("bench-press", { x: WEIGHT_BENCH.uprights.toX, y: 0, z: 0 });
  return {
    innerX: WEIGHT_BENCH.uprights.innerZ * GYM_MODEL_SCALE,
    nearZ: Math.max(near.z, far.z),
    farZ: Math.min(near.z, far.z),
  };
})();

/**
 * Height of the sit-up pad's top where the hips lie (z = 0): the pad's head end, `from` metres
 * behind, is lower by the slope and stays `headEndClearanceM` off the ground.
 */
export const SITUP_HIP_SURFACE_M =
  SITUP.headEndClearanceM +
  SITUP.pad.thickness / Math.cos(SITUP_DECLINE_RAD) +
  Math.tan(SITUP_DECLINE_RAD) * -SITUP.pad.from;

/** Height of the sit-up pad's top at `z` along its item (the pad slopes up towards the feet). */
export function situpSurfaceY(z: number): number {
  return SITUP_HIP_SURFACE_M + Math.tan(SITUP_DECLINE_RAD) * z;
}

/** The hips joint lying on a pad whose top is `padTopY` high at the item's origin (a flat bench). */
export function lyingHips(padTopY: number): Vec3 {
  return { x: 0, y: padTopY + BACK_DEPTH_MODEL_M * SCALE, z: 0 };
}

/**
 * The hips joint on the sit-up bench, in the item's frame: a back's depth off the sloping pad along
 * its normal.
 */
export function situpHips(): Vec3 {
  const back = BACK_DEPTH_MODEL_M * SCALE;
  return {
    x: 0,
    y: SITUP_HIP_SURFACE_M + Math.cos(SITUP_DECLINE_RAD) * back,
    z: -Math.sin(SITUP_DECLINE_RAD) * back,
  };
}

/** The hips joint seated on a machine's seat (`seat`: the seat's top under the hips, model space). */
export function seatedHips(machineId: string, seat: ModelPoint): Vec3 {
  const local = machineLocal(machineId, seat);
  return { x: local.x, y: local.y + SEAT_HIP_LIFT_M, z: local.z };
}

/** How the body is pitched about its lateral axis (degrees): upright 0, lying on a flat bench -90. */
export function stationPitchDeg(station: Station): number {
  return station.root.pitchDeg;
}

/**
 * A point of an item's own frame in the world, written into `out` (the frame loop's version of the
 * park's `itemPoint`, which returns a fresh point).
 */
export function itemPointInto(
  item: Station["item"],
  local: { x: number; y: number; z: number },
  out: Vec3,
): Vec3 {
  const yaw = degToRad(item.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  out.x = item.at.x + local.x * cos + local.z * sin;
  out.y = local.y;
  out.z = item.at.z - local.x * sin + local.z * cos;
  return out;
}

const pullScratch = { up: 0, forward: 0 };
const localScratch = { x: 0, y: 0, z: 0 };

/**
 * Where the body's root (between the soles, on the line of the joints) is in the item's frame,
 * `amount` (0..1) of the way through a repetition, by the station's family:
 * - hanging: held where the hands meet the bar (`local`): it rises, and moves back, by exactly
 *   what the arms shorten;
 * - lying and seated: `local` is the hips joint; the root lies the hips' height from it down the
 *   body, pitched by `pitchDeg` (the hips keep their place, the posture floats);
 * - standing: `local` is the root itself (the feet on the floor).
 */
export function stationRootLocal(
  station: Pick<Station, "root">,
  amount: number,
  out: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
  const { family, local, pitchDeg } = station.root;
  out.x = local.x;
  if (family === "hanging") {
    const hand = pullupHand(amount, pullScratch);
    out.y = local.y - hand.up;
    out.z = local.z - hand.forward;
    return out;
  }
  if (family === "standing") {
    out.y = local.y;
    out.z = local.z;
    return out;
  }
  // The body's up, pitched about x by `pitchDeg` (three's turn: +y goes to (0, cos, sin)).
  const pitch = degToRad(pitchDeg);
  const hips = HIPS_Y_M * SCALE;
  out.y = local.y - Math.cos(pitch) * hips;
  out.z = local.z - Math.sin(pitch) * hips;
  return out;
}

/**
 * Where the body's root is in the world, `amount` (0..1) of the way through a repetition (see
 * `stationRootLocal`). Writes into `out` when given (no allocation in the frame loop).
 */
export function stationRoot(
  station: Station,
  amount: number,
  out: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
  stationRootLocal(station, amount, localScratch);
  return itemPointInto(station.item, localScratch, out);
}

/** The torso's joint above the hips' and the shoulders' above the torso's (model space). */
const TORSO_Y_M = ADVENTURER_JOINTS.find((joint) => joint.name === "torso")?.at.y ?? HIPS_Y_M;

/**
 * The middle between the hands on the lat pulldown, in the item's frame, `amount` of the way
 * through a repetition, the hips at `hips` (item frame): the grip of
 * `CHARACTER.pose.postures.latPulldown` (over the shoulders, in front of them) turned with the
 * torso's lean back. The pose reaches it with both arms (`gymPostures.ts`), so it goes down a
 * straight line, and the bar slides on it (`translate`).
 */
export function latGripLocal(hips: Vec3, amount: number): Vec3 {
  const { grip, torsoDeg } = POSE.latPulldown;
  const lean = degToRad(torsoDeg);
  const up = SHOULDER_Y_M - TORSO_Y_M + mixRep(grip.heightM, amount);
  const forward = grip.forwardM;
  const y = up * Math.cos(lean) - forward * Math.sin(lean);
  const z = up * Math.sin(lean) + forward * Math.cos(lean);
  return {
    x: hips.x,
    y: hips.y + (TORSO_Y_M - HIPS_Y_M + y) * SCALE,
    z: hips.z + z * SCALE,
  };
}
