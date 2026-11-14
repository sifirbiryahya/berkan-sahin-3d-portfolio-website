import { degToRad, type Vec3 } from "@/lib/geometry";

import { ADVENTURER_JOINTS, ADVENTURER_LEG } from "../adventurer";
import { CHARACTER } from "../character";
import { ARM_LENGTH_M, HIPS_Y_M, SHOULDER_Y_M } from "../park/fit";
import { BENCH_PRESS, PULLUP, SITUP, SITUP_DECLINE_RAD } from "./equipment";
import type { Station } from "./stations";

/**
 * The gym's equipment measured against the drawn character (stage 12D): where the hands hold, how
 * high the bar and the benches are and where the body's root is for each station, all derived from
 * the adventurer's own joints, the pose angles of `CHARACTER.pose.postures` and the 1.3 times
 * scale it is drawn at. The poses and the builders read the same numbers, so a bar, a bench and a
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

/** The ankle above the sole (the foot joint's height), model space. */
const ANKLE_MODEL_M = ((): number => {
  const ankle = ADVENTURER_JOINTS.find((joint) => joint.name === "footL");
  if (!ankle) throw new Error("The adventurer has no joint footL");
  return ankle.at.y;
})();

/** The soles of a lying body hang this far over the ground: never in it. */
const SOLE_CLEARANCE_M = 0.03;

/**
 * Where a hand holds, model space, for an arm raised by `upperArmDeg` and bent by `forearmDeg` more
 * (the same angles the pose uses): `y` up the body from the root, `z` in front of it.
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

/** Height of the bench press pad's top: the soles of the shins hanging off its end just clear the ground. */
export const BENCH_PAD_TOP_M =
  (ADVENTURER_LEG.shinM + ANKLE_MODEL_M - BACK_DEPTH_MODEL_M) * SCALE + SOLE_CLEARANCE_M;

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

/** The body's root on a bench press, in the item's frame: the hips on the pad, the feet towards +z. */
const BENCH_ROOT_LOCAL = {
  y: BENCH_PAD_TOP_M + BACK_DEPTH_MODEL_M * SCALE,
  z: HIPS_Y_M * SCALE,
} as const;

/**
 * The body's root on the sit-up bench, in the item's frame. The hips joint lies a back's depth off
 * the pad along its normal; the root is the length of the body's hips-to-root line towards the feet
 * along the slope.
 */
function situpRootLocal(): { y: number; z: number } {
  const sin = Math.sin(SITUP_DECLINE_RAD);
  const cos = Math.cos(SITUP_DECLINE_RAD);
  const back = BACK_DEPTH_MODEL_M * SCALE;
  const hipsY = SITUP_HIP_SURFACE_M + cos * back;
  const hipsZ = -sin * back;
  const hipsToRoot = HIPS_Y_M * SCALE;
  return { y: hipsY + sin * hipsToRoot, z: hipsZ + cos * hipsToRoot };
}

const SITUP_ROOT_LOCAL = situpRootLocal();

/** How the body is pitched about its lateral axis (degrees): upright 0, lying on a flat bench -90. */
export function stationPitchDeg(station: Station): number {
  if (station.kind === "benchPress") return -90;
  if (station.kind === "situp") return -(90 + SITUP.declineDeg);
  return 0;
}

/**
 * A point of an item's own frame in the world, written into `out` (the frame loop's version of the
 * park's `itemPoint`, which returns a fresh point).
 */
function itemPointInto(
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
const barScratch = { y: 0, z: 0 };

/**
 * Where the body's root (between the soles, on the line of the joints) is in the world, `amount`
 * (0..1) of the way through a repetition. A hanging body is held where its hands meet the bar: it
 * rises, and moves back, by exactly what the arms shorten. A lying body does not move. Writes into
 * `out` when given (no allocation in the frame loop).
 */
export function stationRoot(
  station: Station,
  amount: number,
  out: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
  localScratch.x = 0;
  if (station.kind === "pullup") {
    const hand = pullupHand(amount, pullScratch);
    localScratch.y = PULLUP_BAR.y - hand.up;
    localScratch.z = PULLUP_BAR.z - hand.forward;
  } else {
    const local = station.kind === "benchPress" ? BENCH_ROOT_LOCAL : SITUP_ROOT_LOCAL;
    localScratch.y = local.y;
    localScratch.z = local.z;
  }
  return itemPointInto(station.item, localScratch, out);
}

/** The bar between the hands of the bench press, in the item's frame, `amount` of the way through a rep. */
export function benchBarLocal(
  amount: number,
  out: { y: number; z: number } = { y: 0, z: 0 },
): { y: number; z: number } {
  const hand = handModel(
    mixRep(POSE.benchPress.upperArmDeg, amount),
    mixRep(POSE.benchPress.forearmDeg, amount),
    handScratch,
  );
  // Lying on the back: up the body is towards -z, in front of the body is up.
  out.y = BENCH_ROOT_LOCAL.y + hand.z * SCALE;
  out.z = BENCH_ROOT_LOCAL.z - hand.y * SCALE;
  return out;
}

/** The bar in the world `amount` of the way through a repetition (0: on the rack); into `out` when given. */
export function benchBarAt(amount: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  const local = benchBarLocal(amount, barScratch);
  localScratch.x = 0;
  localScratch.y = local.y;
  localScratch.z = local.z;
  return itemPointInto(BENCH_PRESS.item, localScratch, out);
}

/** Where the barbell rests on its hooks: the hands' place at the start of a repetition. */
export const BENCH_BAR_REST: Vec3 = benchBarAt(0);
