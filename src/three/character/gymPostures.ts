import { ADVENTURER_JOINTS } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import { mixRep } from "@/config/gym/fit";
import { ARM_LENGTH_M } from "@/config/park/fit";
import { FULL_TURN, degToRad } from "@/lib/geometry";
import { clamp01 } from "@/store/sequence";

import { legForward } from "./limbs";
import type { Euler3, Pose, PoseParams, Posture } from "./pose";

/**
 * The real gym's postures (stage 16D): the free weights, the machines and the cardio, mixed over
 * the standing pose by `t` like the others in `pose.ts`. Every one holds the idle sway still (the
 * hips' roll and shift, the arms' breathing), so the hands are where `life/exercise/hands.ts`
 * computes them and the moving parts stay in them. Angles from `CHARACTER.pose.postures`.
 */

const P = CHARACTER.pose.postures;
const rad = degToRad;

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** The repetition, clamped. */
function repOf(params: PoseParams): number {
  return clamp01(params.exerciseRep);
}

/** A cycle's phase (radians) on the free clock; still under reduced motion. */
function cyclePhase(params: PoseParams, cycleS: number): number {
  return params.reducedMotion ? 0 : (params.timeS * FULL_TURN) / cycleS;
}

/** Both joints of a pair swung (x) towards the same angle. */
function swing(left: Euler3, right: Euler3, angle: number, t: number): void {
  left.x = mix(left.x, angle, t);
  right.x = mix(right.x, angle, t);
}

/** A pair spread sideways (z): the left one towards +x, the right one mirrored. */
function spread(left: Euler3, right: Euler3, angle: number, t: number): void {
  left.z = mix(left.z, angle, t);
  right.z = mix(right.z, -angle, t);
}

/** The idle sway held still: no roll or shift of the hips, no twist of the torso, no arm turn. */
function holdStill(out: Pose, t: number): void {
  out.hips.y = mix(out.hips.y, 0, t);
  out.hips.z = mix(out.hips.z, 0, t);
  out.torso.y = mix(out.torso.y, 0, t);
  out.torso.z = mix(out.torso.z, 0, t);
  out.hipsOffset.x = mix(out.hipsOffset.x, 0, t);
  out.upperArmL.y = mix(out.upperArmL.y, 0, t);
  out.upperArmR.y = mix(out.upperArmR.y, 0, t);
  out.forearmL.y = mix(out.forearmL.y, 0, t);
  out.forearmR.y = mix(out.forearmR.y, 0, t);
  out.forearmL.z = mix(out.forearmL.z, 0, t);
  out.forearmR.z = mix(out.forearmR.z, 0, t);
}

/** Seated legs: the thighs forward, the knees bent, a little apart. */
function seatedLegs(out: Pose, thighDeg: number, shinDeg: number, spreadDeg: number, t: number) {
  swing(out.thighL, out.thighR, rad(thighDeg), t);
  swing(out.shinL, out.shinR, rad(shinDeg), t);
  spread(out.thighL, out.thighR, rad(spreadDeg), t);
}

/** Arms posed outright: raised (x) by `upperDeg`, bent by `foreDeg`, spread by `outDeg`. */
function arms(out: Pose, upperDeg: number, foreDeg: number, outDeg: number, t: number): void {
  swing(out.upperArmL, out.upperArmR, rad(upperDeg), t);
  swing(out.forearmL, out.forearmR, rad(foreDeg), t);
  spread(out.upperArmL, out.upperArmR, rad(outDeg), t);
}

/**
 * The forearms turned up from arms held out sideways (about their own z: the left one towards +x,
 * which the spread upper arm has turned upwards).
 */
function forearmsUp(out: Pose, upDeg: number, t: number): void {
  out.forearmL.z = mix(out.forearmL.z, rad(upDeg), t);
  out.forearmR.z = mix(out.forearmR.z, -rad(upDeg), t);
}

/**
 * A back squat: the bar on the upper back (the hands hold it by the shoulders), the knees and hips
 * bend, the torso leans in. The hips move back by as much as the ankles would come forward, so the
 * feet stay planted under the body's root.
 */
function applySquat(params: PoseParams, out: Pose, t: number): void {
  const p = P.squat;
  const rep = repOf(params);
  const thigh = rad(mixRep(p.thighDeg, rep));
  const shin = rad(mixRep(p.shinDeg, rep));
  swing(out.thighL, out.thighR, thigh, t);
  swing(out.shinL, out.shinR, shin, t);
  out.torso.x = mix(out.torso.x, rad(mixRep(p.torsoDeg, rep)), t);
  out.head.x = mix(out.head.x, rad(mixRep(p.headDeg, rep)), t);
  arms(out, p.upperArmDeg, p.forearmDeg, p.armOutDeg, t);
  forearmsUp(out, p.forearmUpDeg, t);
  out.hipsOffset.z = mix(out.hipsOffset.z, -legForward(thigh, shin), t);
}

/** A seated shoulder press: the dumbbells from the shoulders to overhead. */
function applyShoulderPress(params: PoseParams, out: Pose, t: number): void {
  const p = P.shoulderPress;
  const rep = repOf(params);
  arms(out, mixRep(p.upperArmDeg, rep), mixRep(p.forearmDeg, rep), p.armOutDeg, t);
  seatedLegs(out, p.thighDeg, p.shinDeg, p.thighSpreadDeg, t);
  out.torso.x = mix(out.torso.x, 0, t);
}

/** A lateral raise: the arms rise sideways to the level of the shoulders. */
function applyLateralRaise(params: PoseParams, out: Pose, t: number): void {
  const p = P.lateralRaise;
  arms(out, p.upperArmDeg, p.forearmDeg, mixRep(p.armOutDeg, repOf(params)), t);
  out.torso.x = mix(out.torso.x, 0, t);
}

/** A curl (dumbbells, or the EZ bar with the hands closer): the forearms come up. */
function applyCurl(
  params: PoseParams,
  p: typeof P.dumbbellCurl | typeof P.ezCurl,
  out: Pose,
  t: number,
): void {
  arms(out, p.upperArmDeg, mixRep(p.forearmDeg, repOf(params)), p.armOutDeg, t);
  out.torso.x = mix(out.torso.x, 0, t);
}

/**
 * The pec deck: the upper arms held out at shoulder height, the forearms up against the pads, the
 * arms swinging in about the vertical.
 */
function applyPecDeck(params: PoseParams, out: Pose, t: number): void {
  const p = P.pecDeck;
  const swingIn = rad(mixRep(p.swingDeg, repOf(params)));
  swing(out.upperArmL, out.upperArmR, 0, t);
  swing(out.forearmL, out.forearmR, 0, t);
  spread(out.upperArmL, out.upperArmR, rad(p.armOutDeg), t);
  // About the vertical: the left arm (towards +x) swings forward with a negative turn.
  out.upperArmL.y = mix(out.upperArmL.y, -swingIn, t);
  out.upperArmR.y = mix(out.upperArmR.y, swingIn, t);
  forearmsUp(out, p.forearmUpDeg, t);
  seatedLegs(out, p.thighDeg, p.shinDeg, p.thighSpreadDeg, t);
  out.torso.x = mix(out.torso.x, 0, t);
}

/** The shoulder joint's distance from the body's middle (model space). */
const SHOULDER_X_M = ADVENTURER_JOINTS.find((joint) => joint.name === "upperArmL")?.at.x ?? 0;
/** The scratch of `reachArm` (no allocation per frame). */
const reach = { tiltRad: 0, outRad: 0, elbowRad: 0 };

/**
 * The left arm's angles that put its glove at a point of the torso's frame, from the shoulder
 * joint (`x` outwards, `y` up, `z` forwards; model metres): the arm's plane tilted about x
 * through the point, the upper arm spread (z) and the elbow bent in that plane (two-link reach,
 * the elbow out and down). The right arm mirrors it. Writes into `reach`.
 */
function reachArm(x: number, y: number, z: number): void {
  const upper = ARM_LENGTH_M.upper;
  const fore = ARM_LENGTH_M.fore;
  const along = Math.hypot(y, z);
  reach.tiltRad = Math.atan2(z, y);
  const cosElbow = (x * x + along * along - upper * upper - fore * fore) / (2 * upper * fore);
  reach.elbowRad = Math.acos(Math.min(1, Math.max(-1, cosElbow)));
  reach.outRad =
    Math.atan2(x, -along) -
    Math.atan2(fore * Math.sin(reach.elbowRad), upper + fore * Math.cos(reach.elbowRad));
}

/**
 * The lat pulldown: the hands go straight down at a fixed grip, from nearly straight arms overhead
 * to the upper chest (the arms reach the bar, `reachArm`: the elbows come down to the sides); the
 * torso leans back a little.
 */
function applyLatPulldown(params: PoseParams, out: Pose, t: number): void {
  const p = P.latPulldown;
  const { grip } = p;
  reachArm(grip.halfWidthM - SHOULDER_X_M, mixRep(grip.heightM, repOf(params)), grip.forwardM);
  // Turning down-pointing arms about x by the tilt puts their plane through the point.
  swing(out.upperArmL, out.upperArmR, reach.tiltRad, t);
  spread(out.upperArmL, out.upperArmR, reach.outRad, t);
  swing(out.forearmL, out.forearmR, 0, t);
  spread(out.forearmL, out.forearmR, reach.elbowRad, t);
  seatedLegs(out, p.thighDeg, p.shinDeg, p.thighSpreadDeg, t);
  out.torso.x = mix(out.torso.x, rad(p.torsoDeg), t);
}

/** The seated row: the handles from the arms' reach to the torso, the torso a little back. */
function applySeatedRow(params: PoseParams, out: Pose, t: number): void {
  const p = P.seatedRow;
  const rep = repOf(params);
  arms(out, mixRep(p.upperArmDeg, rep), mixRep(p.forearmDeg, rep), p.armOutDeg, t);
  seatedLegs(out, p.thighDeg, p.shinDeg, p.thighSpreadDeg, t);
  out.torso.x = mix(out.torso.x, rad(mixRep(p.torsoDeg, rep)), t);
}

/** The leg press (the mount reclines the body): the knees bend to the chest and push out again. */
function applyLegPress(params: PoseParams, out: Pose, t: number): void {
  const p = P.legPress;
  const rep = repOf(params);
  seatedLegs(out, mixRep(p.thighDeg, rep), mixRep(p.shinDeg, rep), p.thighSpreadDeg, t);
  arms(out, p.upperArmDeg, p.forearmDeg, p.armOutDeg, t);
  out.torso.x = mix(out.torso.x, 0, t);
}

/** The leg extension and the leg curl: seated, the shins swing out or in, the hands on the grips. */
function applyLegMachine(
  params: PoseParams,
  p: typeof P.legExtension | typeof P.legCurl,
  out: Pose,
  t: number,
): void {
  seatedLegs(out, p.thighDeg, mixRep(p.shinDeg, repOf(params)), 0, t);
  arms(out, p.upperArmDeg, p.forearmDeg, p.armOutDeg, t);
  out.torso.x = mix(out.torso.x, 0, t);
}

/** Walking in place on the treadmill: the walk's swing of legs and arms on its own clock. */
function applyTreadmill(params: PoseParams, out: Pose, t: number): void {
  const p = P.treadmill;
  const phase = cyclePhase(params, p.cycleS);
  const sin = Math.sin(phase);
  const cos = Math.cos(phase);
  const thigh = rad(p.thighSwingDeg) * sin;
  const knee = rad(p.kneeDeg);
  out.thighL.x = mix(out.thighL.x, -thigh, t);
  out.thighR.x = mix(out.thighR.x, thigh, t);
  out.shinL.x = mix(out.shinL.x, knee * Math.max(0, cos), t);
  out.shinR.x = mix(out.shinR.x, knee * Math.max(0, -cos), t);
  const armSwing = rad(p.armSwingDeg) * sin;
  out.upperArmL.x = mix(out.upperArmL.x, armSwing, t);
  out.upperArmR.x = mix(out.upperArmR.x, -armSwing, t);
  swing(out.forearmL, out.forearmR, -rad(p.elbowDeg), t);
  out.torso.x = mix(out.torso.x, rad(p.torsoDeg), t);
}

/** Pedalling the air bike: the legs go round half a turn apart, the arms push and pull with them. */
function applyBike(params: PoseParams, out: Pose, t: number): void {
  const p = P.bike;
  const phase = cyclePhase(params, p.cycleS);
  const sin = Math.sin(phase);
  const cos = Math.cos(phase);
  out.thighL.x = mix(out.thighL.x, rad(p.thighDeg + p.thighSwingDeg * sin), t);
  out.thighR.x = mix(out.thighR.x, rad(p.thighDeg - p.thighSwingDeg * sin), t);
  out.shinL.x = mix(out.shinL.x, rad(p.shinDeg + p.shinSwingDeg * cos), t);
  out.shinR.x = mix(out.shinR.x, rad(p.shinDeg - p.shinSwingDeg * cos), t);
  out.upperArmL.x = mix(out.upperArmL.x, rad(p.upperArmDeg - p.upperArmSwingDeg * sin), t);
  out.upperArmR.x = mix(out.upperArmR.x, rad(p.upperArmDeg + p.upperArmSwingDeg * sin), t);
  swing(out.forearmL, out.forearmR, rad(p.forearmDeg), t);
  spread(out.upperArmL, out.upperArmR, rad(p.armOutDeg), t);
  out.torso.x = mix(out.torso.x, rad(p.torsoDeg), t);
}

/** Applies one of the real gym's postures (`GYM_EXTRA` of `pose.ts`). */
export function applyGymPosture(params: PoseParams, posture: Posture, out: Pose, t: number): void {
  holdStill(out, t);
  switch (posture) {
    case "squat":
      return applySquat(params, out, t);
    case "shoulderPress":
      return applyShoulderPress(params, out, t);
    case "lateralRaise":
      return applyLateralRaise(params, out, t);
    case "dumbbellCurl":
      return applyCurl(params, P.dumbbellCurl, out, t);
    case "ezCurl":
      return applyCurl(params, P.ezCurl, out, t);
    case "pecDeck":
      return applyPecDeck(params, out, t);
    case "latPulldown":
      return applyLatPulldown(params, out, t);
    case "seatedRow":
      return applySeatedRow(params, out, t);
    case "legPress":
      return applyLegPress(params, out, t);
    case "legExtension":
      return applyLegMachine(params, P.legExtension, out, t);
    case "legCurl":
      return applyLegMachine(params, P.legCurl, out, t);
    case "treadmill":
      return applyTreadmill(params, out, t);
    case "bike":
      return applyBike(params, out, t);
    default:
      return;
  }
}
