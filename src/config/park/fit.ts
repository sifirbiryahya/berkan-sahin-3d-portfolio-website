import { ADVENTURER_JOINTS, ADVENTURER_PARTS } from "../adventurer";
import { CHARACTER } from "../character";
import { degToRad } from "@/lib/geometry";

/**
 * How the park's equipment is measured against the character (stage 12C): the body drawn 1.3 times
 * life size, the reach of its raised arms and how high its hands hold a bar when it hangs. The
 * monkey bars and the slide's ladder are sized from these (unit-tested in `park.test.ts`).
 */

const joint = (name: string): number => {
  const found = ADVENTURER_JOINTS.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`The adventurer has no joint ${name}`);
  return found.at.y;
};

/** The glove at the end of the forearm: where the hand holds (model space, y). */
const GLOVE_Y =
  ADVENTURER_PARTS.find((part) => part.bone === "forearm" && part.color === "leather")?.at.y ?? 0;

/** Lengths of the arm in model space: shoulder to elbow, elbow to the glove. */
const UPPER_ARM_M = joint("upperArmL") - joint("forearmL");
const FOREARM_M = joint("forearmL") - GLOVE_Y;
/** The two arm lengths (model space), for the gym's measure of the hands. */
export const ARM_LENGTH_M = { upper: UPPER_ARM_M, fore: FOREARM_M } as const;
/** The shoulder joint above the root (model space). */
export const SHOULDER_Y_M = joint("upperArmL");
/** The hips joint above the root (model space). */
export const HIPS_Y_M = joint("hips");

/** The body as it is drawn, in metres. */
export const CHARACTER_DRAWN = {
  heightM: CHARACTER.body.heightM * CHARACTER.scale,
  /** The shoulder joint above the feet. */
  shoulderM: joint("upperArmL") * CHARACTER.scale,
  /** Hip joint above the feet (standing). */
  hipM: joint("hips") * CHARACTER.scale,
} as const;

/**
 * How far above the feet the hand holds, for an arm raised by `upperArmDeg` (negative swings the
 * arm forwards and up; -180 is straight up) and a forearm bent by `forearmDeg` more. Metres, drawn
 * size.
 */
export function gripHeightM(upperArmDeg: number, forearmDeg: number): number {
  const upper = degToRad(upperArmDeg);
  const fore = degToRad(upperArmDeg + forearmDeg);
  const rise = -UPPER_ARM_M * Math.cos(upper) - FOREARM_M * Math.cos(fore);
  return (joint("upperArmL") + rise) * CHARACTER.scale;
}
