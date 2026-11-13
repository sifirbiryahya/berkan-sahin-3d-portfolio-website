import { ADVENTURER_LEG, type JointName } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import { FULL_TURN, degToRad } from "@/lib/geometry";
import { clamp01, ease } from "@/store/sequence";

import type { GestureKind } from "./gesture";

/**
 * The pose of the adventurer's joints as a pure function of a few numbers: no three types, no
 * allocation when an output pose is passed in. Angles are radians in three's convention (rotation
 * about the joint's local x for swings): on a hanging limb a NEGATIVE x swings the lower end
 * forwards (+z), a positive one backwards; on the torso and head a positive x leans / nods forwards;
 * a positive z swings a hanging limb towards +x (the character's left). Offsets are metres.
 *
 * Idle: breathing, a slow weight shift, a drifting head. Walk: legs and arms swing in opposition,
 * shoulders counter-rotate against the hips, the coat tail and the sword trail. The two are mixed
 * by `walkBlend`. The walk phase advances with the DISTANCE walked (`advanceWalkPhase`), and the
 * thigh swing is the exact angle that carries a straight leg one step in half a cycle, so the planted
 * foot stays where it is on the ground; the hips are lowered so the lower foot touches the ground.
 */

export interface Euler3 {
  x: number;
  y: number;
  z: number;
}

/** A rotation for every joint, plus how far the hips move from their rest place (metres). */
export type Pose = Record<JointName, Euler3> & { hipsOffset: Euler3 };

export interface PoseParams {
  /** Walk cycle phase in radians (from `advanceWalkPhase`); one turn is one stride. */
  walkPhase: number;
  /** 0 = idle, 1 = walk (from the crossfade). */
  walkBlend: number;
  /** Ground speed; sets the stride, the lean and the arm swing. */
  speedMps: number;
  /** A free-running clock in seconds for the idle motion. */
  timeS: number;
  gesture: GestureKind | null;
  /** How far the gesture has got, 0..1. */
  gestureProgress: number;
  /** No idle sway, no twist or lean; the limbs swing only a little. */
  reducedMotion: boolean;
  /** Sitting (a bench, a swing that the hands hold on to) or crouching to pet; `stand` otherwise. */
  posture: Posture;
  /** How far the body has gone into `posture`, 0..1 (eased by the caller). */
  postureBlend: number;
}

export type Posture = "stand" | "sit" | "swing" | "crouch";

const zero = (): Euler3 => ({ x: 0, y: 0, z: 0 });

export function createPose(): Pose {
  return {
    hipsOffset: zero(),
    hips: zero(),
    torso: zero(),
    head: zero(),
    upperArmL: zero(),
    forearmL: zero(),
    upperArmR: zero(),
    forearmR: zero(),
    thighL: zero(),
    shinL: zero(),
    footL: zero(),
    thighR: zero(),
    shinR: zero(),
    footR: zero(),
    coatTail: zero(),
    sword: zero(),
    satchel: zero(),
  };
}

export function createPoseParams(): PoseParams {
  return {
    walkPhase: 0,
    walkBlend: 0,
    speedMps: 0,
    timeS: 0,
    gesture: null,
    gestureProgress: 0,
    reducedMotion: false,
    posture: "stand",
    postureBlend: 0,
  };
}

const { idle: IDLE_DEG, walk: WALK_DEG, run: RUN_DEG, reduced: REDUCED, gestures } = CHARACTER.pose;
const CLOSE_DEG = gestures.closeDoor;
const POSTURE_DEG = CHARACTER.pose.postures;
const MAX_SPEED_MPS = CHARACTER.motion.maxSpeedMps;
const RUN_SPEED_MPS = CHARACTER.motion.run.speedMps;
const HALF = 1 / 2;
const LEG_M = ADVENTURER_LEG.thighM + ADVENTURER_LEG.shinM;

const IDLE = {
  breathTorso: degToRad(IDLE_DEG.breathTorsoDeg),
  breathArm: degToRad(IDLE_DEG.breathArmDeg),
  armOut: degToRad(IDLE_DEG.armOutDeg),
  elbow: degToRad(IDLE_DEG.elbowDeg),
  shiftRoll: degToRad(IDLE_DEG.shiftRollDeg),
  headYaw: degToRad(IDLE_DEG.headYawDeg),
  headPitch: degToRad(IDLE_DEG.headPitchDeg),
  headRoll: degToRad(IDLE_DEG.headRollDeg),
  tail: degToRad(IDLE_DEG.tailDeg),
};

const WALK = {
  knee: degToRad(WALK_DEG.kneeBendDeg),
  armSwing: degToRad(WALK_DEG.armSwingDeg),
  elbowBase: degToRad(WALK_DEG.elbowBaseDeg),
  elbowPace: degToRad(WALK_DEG.elbowPaceDeg),
  hipYaw: degToRad(WALK_DEG.hipYawDeg),
  torsoYaw: degToRad(WALK_DEG.torsoYawDeg),
  leanBase: degToRad(WALK_DEG.leanBaseDeg),
  leanPace: degToRad(WALK_DEG.leanPaceDeg),
  tailTrail: degToRad(WALK_DEG.tailTrailDeg),
  tailFlap: degToRad(WALK_DEG.tailFlapDeg),
  swordSwing: degToRad(WALK_DEG.swordSwingDeg),
  satchelSwing: degToRad(WALK_DEG.satchelSwingDeg),
};

const RUN = {
  knee: degToRad(RUN_DEG.kneeExtraDeg),
  lean: degToRad(RUN_DEG.leanExtraDeg),
  arm: degToRad(RUN_DEG.armExtraDeg),
  elbow: degToRad(RUN_DEG.elbowExtraDeg),
};

/** How far a speed is from the top walking speed towards the running speed: 0 walking, 1 running. */
export function runBlend(speedMps: number): number {
  return clamp01((speedMps - MAX_SPEED_MPS) / (RUN_SPEED_MPS - MAX_SPEED_MPS));
}

const CLOSE = {
  armReach: degToRad(CLOSE_DEG.armReachDeg),
  armPush: degToRad(CLOSE_DEG.armPushDeg),
  elbow: degToRad(CLOSE_DEG.elbowDeg),
  offArm: degToRad(CLOSE_DEG.offArmDeg),
  lean: degToRad(CLOSE_DEG.leanDeg),
  pushLean: degToRad(CLOSE_DEG.pushLeanDeg),
  nod: degToRad(CLOSE_DEG.nodDeg),
  lungeFront: degToRad(CLOSE_DEG.lungeFrontDeg),
  lungeBack: degToRad(CLOSE_DEG.lungeBackDeg),
  lungeKnee: degToRad(CLOSE_DEG.lungeKneeDeg),
};

/** Distance covered by one full walk cycle at a ground speed: longer strides when faster (running too). */
export function strideAt(speedMps: number): number {
  const pace = clamp01(speedMps / MAX_SPEED_MPS);
  const walk = WALK_DEG.strideMinM + (WALK_DEG.strideMaxM - WALK_DEG.strideMinM) * pace;
  return walk + (RUN_DEG.strideMaxM - WALK_DEG.strideMaxM) * runBlend(speedMps);
}

/**
 * The thigh swing (radians, each way from vertical) that moves a straight leg half a stride in
 * half a cycle: the step is `2 * leg * sin(angle)`, the step is half the stride.
 */
export function thighAmplitude(strideM: number): number {
  return Math.asin(Math.min(1, strideM / 2 / (2 * LEG_M)));
}

/** The walk phase after `distanceM` metres more at `speedMps` (wrapped to one turn). */
export function advanceWalkPhase(phase: number, distanceM: number, speedMps: number): number {
  return (phase + (FULL_TURN * distanceM) / strideAt(speedMps)) % FULL_TURN;
}

/** Mixes two values: `a` at 0, `b` at 1. */
function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** How far the arm is up during the close-door gesture: 0 at both ends, 1 while it pushes. */
export function closeDoorRaised(progress: number): number {
  const { raiseUntil, releaseFrom } = CLOSE_DEG;
  const up = ease("easeInOutSine", progress / raiseUntil);
  const down = 1 - ease("easeInOutSine", (progress - releaseFrom) / (1 - releaseFrom));
  return Math.min(up, down);
}

/** The extra shove between raising and releasing the arm: 0 at its ends, 1 in the middle. */
export function closeDoorPush(progress: number): number {
  const { raiseUntil, releaseFrom } = CLOSE_DEG;
  return Math.sin(Math.PI * clamp01((progress - raiseUntil) / (releaseFrom - raiseUntil)));
}

/**
 * Writes the pose for `params` into `out` (a fresh pose when none is given) and returns it. With an
 * `out` it allocates nothing, so the frame loop can call it every frame.
 */
export function poseAt(params: PoseParams, out: Pose = createPose()): Pose {
  const w = clamp01(params.walkBlend);
  const calm = params.reducedMotion;
  const pace = clamp01(params.speedMps / MAX_SPEED_MPS);
  const limb = calm ? REDUCED.limbScale : 1;
  const body = calm ? 0 : 1;

  // Idle clocks (frozen under reduced motion).
  const breath = calm ? 0 : Math.sin((params.timeS * FULL_TURN) / IDLE_DEG.breathPeriodS);
  const shift = calm ? 0 : Math.sin((params.timeS * FULL_TURN) / IDLE_DEG.shiftPeriodS);
  const headAngle = (params.timeS * FULL_TURN) / IDLE_DEG.headPeriodS;
  const headYaw = calm ? 0 : Math.sin(headAngle);
  const headPitch = calm ? 0 : Math.cos(headAngle);

  // Walk clocks: the left side runs `walkPhase`, the right side half a cycle behind.
  const sinL = Math.sin(params.walkPhase);
  const cosL = Math.cos(params.walkPhase);
  const swing = thighAmplitude(strideAt(params.speedMps)) * WALK_DEG.amplitudeScale * limb;
  const run = runBlend(params.speedMps);
  const armSwing = (WALK.armSwing * (HALF + HALF * pace) + RUN.arm * run) * limb;
  const elbowWalk = WALK.elbowBase + WALK.elbowPace * pace + RUN.elbow * run;
  const knee = WALK.knee + RUN.knee * run;
  const twist = (WALK.hipYaw + WALK.torsoYaw) * body;
  const lean = (WALK.leanBase + WALK.leanPace * pace + RUN.lean * run) * body;

  out.hips.y = mix(0, -WALK.hipYaw * sinL * body, w);
  out.hips.z = mix(shift * IDLE.shiftRoll, 0, w);

  out.torso.x = mix(breath * IDLE.breathTorso, lean, w);
  out.torso.y = mix(0, twist * sinL, w);

  out.head.x = mix(headPitch * IDLE.headPitch, -lean * WALK_DEG.headCounter, w);
  out.head.y = mix(headYaw * IDLE.headYaw, -twist * sinL * WALK_DEG.headCounter, w);
  out.head.z = mix(headYaw * IDLE.headRoll, 0, w);

  const flap = HALF - HALF * Math.cos(2 * params.walkPhase);
  out.coatTail.x = mix(
    breath * IDLE.tail,
    (WALK.tailTrail * pace + WALK.tailFlap * flap) * body,
    w,
  );
  out.sword.x = mix(0, WALK.swordSwing * sinL * body, w);
  out.satchel.x = mix(0, -WALK.satchelSwing * sinL * body, w);

  // Legs: the right one runs half a cycle behind (sin and cos change sign).
  out.thighL.x = mix(0, -swing * sinL, w);
  out.thighR.x = mix(0, swing * sinL, w);
  out.shinL.x = mix(0, knee * limb * Math.max(0, cosL), w);
  out.shinR.x = mix(0, knee * limb * Math.max(0, -cosL), w);

  // Arms: each swings against the leg on its side; the elbow bends more with the arm forward.
  const breathArm = breath * IDLE.breathArm;
  out.upperArmL.x = mix(breathArm * HALF, armSwing * sinL, w);
  out.upperArmR.x = mix(breathArm * HALF, -armSwing * sinL, w);
  out.upperArmL.z = IDLE.armOut + mix(breathArm, 0, w);
  out.upperArmR.z = -IDLE.armOut - mix(breathArm, 0, w);
  out.forearmL.x = -mix(
    IDLE.elbow,
    (WALK.elbowBase + (elbowWalk - WALK.elbowBase) * (HALF - HALF * sinL)) * limb,
    w,
  );
  out.forearmR.x = -mix(
    IDLE.elbow,
    (WALK.elbowBase + (elbowWalk - WALK.elbowBase) * (HALF + HALF * sinL)) * limb,
    w,
  );

  out.hipsOffset.x = mix(shift * IDLE_DEG.shiftM, 0, w);
  out.hipsOffset.z = 0;

  if (params.gesture === "closeDoor") {
    const raised = closeDoorRaised(params.gestureProgress);
    const push = closeDoorPush(params.gestureProgress);
    out.upperArmR.x -= CLOSE.armReach * raised + CLOSE.armPush * push;
    out.forearmR.x -= CLOSE.elbow * raised;
    out.upperArmL.x -= CLOSE.offArm * raised;
    out.torso.x += CLOSE.lean * raised + CLOSE.pushLean * push;
    out.head.x += CLOSE.nod * raised;
    out.thighL.x -= CLOSE.lungeFront * raised;
    out.thighR.x += CLOSE.lungeBack * raised;
    out.shinL.x += CLOSE.lungeKnee * raised;
  }

  applyPosture(params, out);

  // The ankle keeps the sole roughly level; the hips sit as low as the lower foot needs.
  out.footL.x = -(out.thighL.x + out.shinL.x) * WALK_DEG.ankleLevel;
  out.footR.x = -(out.thighR.x + out.shinR.x) * WALK_DEG.ankleLevel;
  const reachL = legReach(out.thighL.x, out.shinL.x);
  const reachR = legReach(out.thighR.x, out.shinR.x);
  out.hipsOffset.y = Math.max(reachL, reachR) - LEG_M;

  return out;
}

/** Blend both sides of a limb pair towards an angle (x). */
function towards(joint: Euler3, angle: number, t: number): void {
  joint.x = mix(joint.x, angle, t);
}

/**
 * Sitting, riding a swing or crouching to pet, mixed over the standing pose by `postureBlend`. The
 * legs fold (the hips then sink by themselves, see below); a sitter's hands rest on the lap or hold
 * the swing's chains; a crouching one leans in and strokes with the right hand.
 */
function applyPosture(params: PoseParams, out: Pose): void {
  const t = clamp01(params.postureBlend);
  if (params.posture === "stand" || t === 0) return;
  if (params.posture === "crouch") {
    const c = POSTURE_DEG.crouch;
    const pat = params.reducedMotion ? 0 : Math.sin(params.timeS * c.patSpeed);
    for (const thigh of [out.thighL, out.thighR]) towards(thigh, degToRad(c.thighDeg), t);
    for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(c.shinDeg), t);
    towards(out.torso, degToRad(c.torsoDeg), t);
    towards(out.head, degToRad(c.headDeg), t);
    towards(out.upperArmR, -degToRad(c.reachDeg), t);
    out.forearmR.x = mix(out.forearmR.x, -degToRad(c.patDeg) * (HALF + HALF * pat), t);
    return;
  }
  const sit = POSTURE_DEG.sit;
  for (const thigh of [out.thighL, out.thighR]) towards(thigh, degToRad(sit.thighDeg), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(sit.shinDeg), t);
  const arms = params.posture === "swing" ? POSTURE_DEG.swingArms : sit;
  for (const arm of [out.upperArmL, out.upperArmR]) towards(arm, degToRad(arms.upperArmDeg), t);
  for (const forearm of [out.forearmL, out.forearmR])
    towards(forearm, degToRad(arms.forearmDeg), t);
  if (params.posture === "swing") {
    const spread = degToRad(POSTURE_DEG.swingArms.armOutDeg);
    out.upperArmL.z = mix(out.upperArmL.z, spread, t);
    out.upperArmR.z = mix(out.upperArmR.z, -spread, t);
  }
}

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
