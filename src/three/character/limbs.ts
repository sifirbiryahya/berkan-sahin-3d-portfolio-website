import { ADVENTURER_LEG } from "@/config/adventurer";
import { ARM_LENGTH_M } from "@/config/park/fit";
import type { Vec3 } from "@/lib/geometry";

/** How far below the hip the ankle is, for a thigh angle and the knee's bend. */
export function legReach(thighX: number, kneeX: number): number {
  return ADVENTURER_LEG.thighM * Math.cos(thighX) + ADVENTURER_LEG.shinM * Math.cos(thighX + kneeX);
}

/** How far in front of the hip the ankle is (negative thigh angles swing it forwards). */
export function legForward(thighX: number, kneeX: number): number {
  return -(
    ADVENTURER_LEG.thighM * Math.sin(thighX) +
    ADVENTURER_LEG.shinM * Math.sin(thighX + kneeX)
  );
}

/** The two joints of a leg (radians, as the pose turns them: a thigh forwards is negative). */
export interface LegAngles {
  thigh: number;
  shin: number;
}

/** A limb is never quite straight or quite folded, so the joints always have a way to bend. */
const REACH_MARGIN_M = 0.004;

function clampReach(distance: number, upper: number, lower: number): number {
  const min = Math.abs(upper - lower) + REACH_MARGIN_M;
  const max = upper + lower - REACH_MARGIN_M;
  return Math.min(max, Math.max(min, distance));
}

function acosClamped(value: number): number {
  return Math.acos(Math.min(1, Math.max(-1, value)));
}

/**
 * The leg that puts the ankle `forward` metres in front of the hip and `down` below it (model
 * metres), the knee bent forwards. A point out of reach is reached towards. Writes into `out`.
 */
export function legTo(forward: number, down: number, out: LegAngles): LegAngles {
  const { thighM, shinM } = ADVENTURER_LEG;
  const d = clampReach(Math.hypot(forward, down), thighM, shinM);
  const lift = acosClamped((thighM * thighM + d * d - shinM * shinM) / (2 * thighM * d));
  const knee = acosClamped((thighM * thighM + shinM * shinM - d * d) / (2 * thighM * shinM));
  out.thigh = -(Math.atan2(forward, down) + lift);
  out.shin = Math.PI - knee;
  return out;
}

/** An arm's joints: the upper arm's turn (x, y, z in three's XYZ order) and the elbow's bend (x). */
export interface ArmAngles {
  x: number;
  y: number;
  z: number;
  elbow: number;
}

const HALF_TURN = Math.PI;
/** Below this a direction has no length of its own (the arm is straight). */
const FLAT = 1e-6;

/** The turn of an angle nearest to none. */
function wrapped(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * The left arm that puts its glove at `target`, from the shoulder joint in the torso's frame (x
 * outwards, y up, z forwards; model metres), with the elbow towards `pole` (a direction): two-link
 * reach. The right arm is its mirror image (y and z turned round). A point out of reach is reached
 * towards. Writes into `out`, allocates nothing.
 */
export function armTo(target: Vec3, pole: Vec3, out: ArmAngles): ArmAngles {
  const { upper, fore } = ARM_LENGTH_M;
  const length = Math.hypot(target.x, target.y, target.z) || 1;
  const d = clampReach(length, upper, fore);
  const ux = target.x / length;
  const uy = target.y / length;
  const uz = target.z / length;
  // Along the line to the hand the elbow is this far, and this far out of the line.
  const along = (upper * upper + d * d - fore * fore) / (2 * d);
  const off = Math.sqrt(Math.max(0, upper * upper - along * along));
  const over = pole.x * ux + pole.y * uy + pole.z * uz;
  let px = pole.x - over * ux;
  let py = pole.y - over * uy;
  let pz = pole.z - over * uz;
  const poleLength = Math.hypot(px, py, pz) || 1;
  px /= poleLength;
  py /= poleLength;
  pz /= poleLength;
  // The upper arm hangs along its own -y: its y axis points from the elbow to the shoulder.
  const yx = -(ux * along + px * off) / upper;
  const yy = -(uy * along + py * off) / upper;
  const yz = -(uz * along + pz * off) / upper;
  // The elbow bends towards the arm's own +z: the forearm's part across the upper arm.
  let zx = ux * d + yx * upper;
  let zy = uy * d + yy * upper;
  let zz = uz * d + yz * upper;
  const lengthwise = zx * yx + zy * yy + zz * yz;
  zx -= lengthwise * yx;
  zy -= lengthwise * yy;
  zz -= lengthwise * yz;
  const across = Math.hypot(zx, zy, zz);
  if (across < FLAT) return out;
  zx /= across;
  zy /= across;
  zz /= across;
  const xx = yy * zz - yz * zy;
  // three's XYZ order: the matrix's columns are the arm's own axes.
  out.y = Math.asin(Math.min(1, Math.max(-1, zx)));
  out.x = Math.atan2(-zy, zz);
  out.z = Math.atan2(-yx, xx);
  out.elbow = -(
    HALF_TURN - acosClamped((upper * upper + fore * fore - d * d) / (2 * upper * fore))
  );
  // The same turn has two names in angles: the smaller one blends best with the other poses.
  const otherX = wrapped(out.x + HALF_TURN);
  const otherY = wrapped(HALF_TURN - out.y);
  const otherZ = wrapped(out.z + HALF_TURN);
  if (
    Math.abs(otherX) + Math.abs(otherY) + Math.abs(otherZ) <
    Math.abs(out.x) + Math.abs(out.y) + Math.abs(out.z)
  ) {
    out.x = otherX;
    out.y = otherY;
    out.z = otherZ;
  }
  return out;
}
