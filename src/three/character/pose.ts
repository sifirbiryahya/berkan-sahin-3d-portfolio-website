import { ADVENTURER_JOINTS, ADVENTURER_LEG, type JointName } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import { mixRep } from "@/config/gym/fit";
import { FULL_TURN, degToRad } from "@/lib/geometry";
import { clamp01, ease } from "@/store/sequence";

import type { GestureKind } from "./gesture";
import { applyGymPosture, footSetRad, reachBoth } from "./gymPostures";
import { legReach } from "./limbs";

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
  /**
   * Sitting (a bench, a swing or a seesaw that the hands hold on to), crouching to pet, climbing,
   * hanging from a bar, sliding down a chute or exercising in the gym; `stand` otherwise.
   */
  posture: Posture;
  /** How far the body has gone into `posture`, 0..1 (eased by the caller). */
  postureBlend: number;
  /**
   * The posture the body is coming from when it goes straight from one to another (the ladder to
   * the bars, the platform to the chute), or `stand`; `postureCrossfade` (0..1, eased by the caller)
   * is how far it has gone from that one into `posture`.
   */
  fromPosture: Posture;
  postureCrossfade: number;
  /**
   * How far through a repetition the exercise is, 0..1 (0: its start, 1: its hardest point); the
   * gym postures mix their angles by it. Always 0 under reduced motion (the body holds its first pose).
   */
  exerciseRep: number;
  /** How far the cardio's legs have gone round (radians): the walk on the treadmill, the pedals. */
  exerciseCycle: number;
  /** How far a weight that is let go first (the leg press's sled) has been taken over, 0..1. */
  exerciseGrip: number;
  /**
   * A mount holds the body (a route, a bar, a bench). Only then do the hanging and lying postures keep
   * the hips up; once the mount is gone and the posture fades out, the feet go to the ground.
   */
  mounted: boolean;
}

export type Posture =
  | "stand"
  | "sit"
  | "swing"
  | "seesaw"
  /** Fun-fair postures (stage 12F): sitting with the hands on a bar (the swinging ship), astride a horse. */
  | "sitHold"
  | "astride"
  | "crouch"
  | "climb"
  | "hang"
  | "slide"
  | "pullup"
  | "benchPress"
  | "situp"
  /** The real gym's exercises (stage 16D). */
  | "squat"
  | "shoulderPress"
  | "lateralRaise"
  | "dumbbellCurl"
  | "ezCurl"
  | "pecDeck"
  | "latPulldown"
  | "seatedRow"
  | "legPress"
  | "legExtension"
  | "legCurl"
  | "treadmill"
  | "bike";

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
    fromPosture: "stand",
    postureCrossfade: 1,
    exerciseRep: 0,
    exerciseCycle: 0,
    exerciseGrip: 1,
    mounted: true,
  };
}

const { idle: IDLE_DEG, walk: WALK_DEG, run: RUN_DEG, reduced: REDUCED, gestures } = CHARACTER.pose;
const CLOSE_DEG = gestures.closeDoor;
const THROW_DEG = gestures.throw;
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

const THROW = {
  arm: degToRad(THROW_DEG.armRaiseDeg),
  elbowDrawn: degToRad(THROW_DEG.elbowDrawnDeg),
  elbowOut: degToRad(THROW_DEG.elbowOutDeg),
  lean: degToRad(THROW_DEG.leanDeg),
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

/** Every part of a pose (the joints and the hips' offset), listed once so a reset allocates nothing. */
const POSE_PARTS = Object.keys(createPose()) as (keyof Pose)[];

/**
 * Puts every angle back to 0. The frame loop reuses one pose, and the postures turn axes that
 * standing and walking never write (a forearm's z in a squat): without this they would keep the
 * last posture's angle for good.
 */
function resetPose(out: Pose): void {
  for (let index = 0; index < POSE_PARTS.length; index += 1) {
    const part = POSE_PARTS[index];
    if (!part) continue;
    out[part].x = 0;
    out[part].y = 0;
    out[part].z = 0;
  }
}

/**
 * Writes the pose for `params` into `out` (a fresh pose when none is given) and returns it. With an
 * `out` it allocates nothing, so the frame loop can call it every frame.
 */
export function poseAt(params: PoseParams, out: Pose = createPose()): Pose {
  resetPose(out);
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

  if (params.gesture === "throw") {
    const { drawnAt, releaseAt } = THROW_DEG;
    const raised =
      ease("easeInOutSine", clamp01(params.gestureProgress / drawnAt)) *
      (1 - ease("easeInOutSine", clamp01((params.gestureProgress - releaseAt) / (1 - releaseAt))));
    const out01 = clamp01((params.gestureProgress - drawnAt) / (releaseAt - drawnAt));
    out.upperArmR.x -= THROW.arm * raised;
    out.forearmR.x -= mix(THROW.elbowDrawn, THROW.elbowOut, out01) * raised;
    out.torso.x += THROW.lean * raised * out01;
  }

  // Straight from one posture into the next: the old one, then the new one mixed over it.
  const t = clamp01(params.postureBlend);
  const crossing = params.fromPosture !== "stand" && params.postureCrossfade < 1;
  const into = crossing ? t * clamp01(params.postureCrossfade) : t;
  if (crossing) applyPosture(params, params.fromPosture, t, out);
  applyPosture(params, params.posture, into, out);

  // The ankle keeps the sole roughly level; the hips sit as low as the lower foot needs.
  out.footL.x = -(out.thighL.x + out.shinL.x) * WALK_DEG.ankleLevel;
  out.footR.x = -(out.thighR.x + out.shinR.x) * WALK_DEG.ankleLevel;
  // On a bench or a machine the sole is set by the pose (it hangs, or lies on the plate or the pedal).
  if (into > 0) {
    const footL = footSetRad(params.posture, out.thighL.x + out.shinL.x);
    const footR = footSetRad(params.posture, out.thighR.x + out.shinR.x);
    if (footL !== null) out.footL.x = mix(out.footL.x, footL, into);
    if (footR !== null) out.footR.x = mix(out.footR.x, footR, into);
  }
  const reachL = legReach(out.thighL.x, out.shinL.x);
  const reachR = legReach(out.thighR.x, out.shinR.x);
  // Hanging and climbing, the feet are not on the ground: the hips do not sink to meet it.
  const grounded = Math.max(reachL, reachR) - LEG_M;
  const floating =
    (floats(params.posture) ? into : 0) + (crossing && floats(params.fromPosture) ? t - into : 0);
  out.hipsOffset.y = mix(grounded, 0, params.mounted ? clamp01(floating) : 0);

  return out;
}

/** Blend both sides of a limb pair towards an angle (x). */
function towards(joint: Euler3, angle: number, t: number): void {
  joint.x = mix(joint.x, angle, t);
}

/**
 * Postures in which the feet are off the ground (the hips keep their height): hanging and climbing,
 * and the gym's, where the body is hung, laid down or seated by its mount and the legs are posed
 * outright. The gym's standing exercises (the squat, the curls, the treadmill) keep the feet on the
 * ground: the hips sink to meet the legs.
 */
const FLOATING: ReadonlySet<Posture> = new Set<Posture>([
  "hang",
  "climb",
  "pullup",
  "benchPress",
  "situp",
  "shoulderPress",
  "pecDeck",
  "latPulldown",
  "seatedRow",
  "legPress",
  "legExtension",
  "legCurl",
  "bike",
]);

function floats(posture: Posture): boolean {
  return FLOATING.has(posture);
}

/** The gym postures that come from `gymPostures.ts` (stage 16D). */
const GYM_EXTRA: ReadonlySet<Posture> = new Set<Posture>([
  "squat",
  "shoulderPress",
  "lateralRaise",
  "dumbbellCurl",
  "ezCurl",
  "pecDeck",
  "latPulldown",
  "seatedRow",
  "legPress",
  "legExtension",
  "legCurl",
  "treadmill",
  "bike",
]);

/** The free-running alternation of a climbing or hanging body: -1..1, still under reduced motion. */
function alternation(params: PoseParams, speed: number): number {
  return params.reducedMotion ? 0 : Math.sin(params.timeS * speed);
}

/** Climbing: the arms reach up and take turns, the knees come up in turn. */
function applyClimb(params: PoseParams, out: Pose, t: number): void {
  const c = POSTURE_DEG.climb;
  const alt = alternation(params, c.speed);
  towards(out.upperArmL, degToRad(c.upperArmDeg + c.armSwingDeg * alt), t);
  towards(out.upperArmR, degToRad(c.upperArmDeg - c.armSwingDeg * alt), t);
  for (const forearm of [out.forearmL, out.forearmR]) towards(forearm, degToRad(c.forearmDeg), t);
  towards(out.thighL, degToRad(c.thighDeg + c.thighSwingDeg * alt), t);
  towards(out.thighR, degToRad(c.thighDeg - c.thighSwingDeg * alt), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(c.shinDeg), t);
  towards(out.torso, degToRad(c.torsoDeg), t);
}

/** Hanging from a bar: the arms nearly straight up, the hands change over, the legs dangle and sway. */
function applyHang(params: PoseParams, out: Pose, t: number): void {
  const h = POSTURE_DEG.hang;
  const alt = alternation(params, h.speed);
  towards(out.upperArmL, degToRad(h.upperArmDeg + h.handSwingDeg * alt), t);
  towards(out.upperArmR, degToRad(h.upperArmDeg - h.handSwingDeg * alt), t);
  for (const forearm of [out.forearmL, out.forearmR]) towards(forearm, degToRad(h.forearmDeg), t);
  towards(out.thighL, degToRad(h.thighDeg + h.legSwingDeg * alt), t);
  towards(out.thighR, degToRad(h.thighDeg - h.legSwingDeg * alt), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(h.shinDeg), t);
  towards(out.torso, 0, t);
}

/** A pull-up: from hanging with the arms straight to the chin over the bar, the knees coming up. */
function applyPullup(params: PoseParams, out: Pose, t: number): void {
  const p = POSTURE_DEG.pullup;
  const rep = clamp01(params.exerciseRep);
  for (const arm of [out.upperArmL, out.upperArmR]) {
    towards(arm, degToRad(mixRep(p.upperArmDeg, rep)), t);
  }
  for (const forearm of [out.forearmL, out.forearmR]) {
    towards(forearm, degToRad(mixRep(p.forearmDeg, rep)), t);
  }
  for (const thigh of [out.thighL, out.thighR])
    towards(thigh, degToRad(mixRep(p.thighDeg, rep)), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(mixRep(p.shinDeg, rep)), t);
  towards(out.torso, 0, t);
  towards(out.head, degToRad(mixRep(p.headDeg, rep)), t);
}

const benchHand = { x: 0, y: 0, z: 0 };

/**
 * A bench press (the body lies on its back, the mount has laid it down): the arms go from straight
 * up over the shoulders to the elbows bent with the bar on the chest; the thighs run along the
 * bench, the shins hang off its end.
 */
function applyBenchPress(params: PoseParams, out: Pose, t: number): void {
  const p = POSTURE_DEG.benchPress;
  const rep = clamp01(params.exerciseRep);
  benchHand.x = p.grip.outM;
  benchHand.y = -mixRep(p.grip.downM, rep);
  benchHand.z = mixRep(p.grip.frontM, rep);
  reachBoth(out, benchHand, p.elbow, t);
  for (const thigh of [out.thighL, out.thighR]) towards(thigh, degToRad(p.thighDeg), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(p.shinDeg), t);
  const spread = degToRad(p.thighSpreadDeg);
  out.thighL.z = mix(out.thighL.z, spread, t);
  out.thighR.z = mix(out.thighR.z, -spread, t);
  towards(out.torso, 0, t);
  towards(out.head, degToRad(p.headDeg), t);
}

/**
 * A sit-up (the body lies on a decline bench): the knees bent with the shins into the pad, the hands
 * behind the head and the torso curling up with the repetition.
 */
function applySitup(params: PoseParams, out: Pose, t: number): void {
  const p = POSTURE_DEG.situp;
  const rep = clamp01(params.exerciseRep);
  for (const thigh of [out.thighL, out.thighR]) towards(thigh, degToRad(p.thighDeg), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(p.shinDeg), t);
  const spread = degToRad(p.thighSpreadDeg);
  out.thighL.z = mix(out.thighL.z, spread, t);
  out.thighR.z = mix(out.thighR.z, -spread, t);
  for (const arm of [out.upperArmL, out.upperArmR]) towards(arm, degToRad(p.upperArmDeg), t);
  for (const forearm of [out.forearmL, out.forearmR]) towards(forearm, degToRad(p.forearmDeg), t);
  out.upperArmL.z = mix(out.upperArmL.z, degToRad(p.armOutDeg), t);
  out.upperArmR.z = mix(out.upperArmR.z, -degToRad(p.armOutDeg), t);
  towards(out.torso, degToRad(mixRep(p.torsoDeg, rep)), t);
  towards(out.head, degToRad(mixRep(p.headDeg, rep)), t);
}

/**
 * Astride a carousel horse: the thighs open to either side and a little forward, the knees bend so the
 * feet hang by the flanks, the hands hold the pole in front.
 */
function applyAstride(out: Pose, t: number): void {
  const a = POSTURE_DEG.astride;
  for (const thigh of [out.thighL, out.thighR]) towards(thigh, degToRad(a.thighDeg), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(a.shinDeg), t);
  const spread = degToRad(a.spreadDeg);
  out.thighL.z = mix(out.thighL.z, spread, t);
  out.thighR.z = mix(out.thighR.z, -spread, t);
  for (const arm of [out.upperArmL, out.upperArmR]) towards(arm, degToRad(a.upperArmDeg), t);
  for (const forearm of [out.forearmL, out.forearmR]) towards(forearm, degToRad(a.forearmDeg), t);
  out.upperArmL.z = mix(out.upperArmL.z, degToRad(a.armOutDeg), t);
  out.upperArmR.z = mix(out.upperArmR.z, -degToRad(a.armOutDeg), t);
}

/** Sliding: seated with the legs straight out in front, the arms up and a little out. */
function applySlide(out: Pose, t: number): void {
  const s = POSTURE_DEG.slide;
  for (const thigh of [out.thighL, out.thighR]) towards(thigh, degToRad(s.thighDeg), t);
  for (const shin of [out.shinL, out.shinR]) towards(shin, degToRad(s.shinDeg), t);
  for (const arm of [out.upperArmL, out.upperArmR]) towards(arm, degToRad(s.upperArmDeg), t);
  for (const forearm of [out.forearmL, out.forearmR]) towards(forearm, degToRad(s.forearmDeg), t);
  out.upperArmL.z = mix(out.upperArmL.z, degToRad(s.armOutDeg), t);
  out.upperArmR.z = mix(out.upperArmR.z, -degToRad(s.armOutDeg), t);
  towards(out.torso, degToRad(s.torsoDeg), t);
  swingSwordBack(out, t);
}

/**
 * On the low seats (the seesaw, the chute) the sword is swung back, turned in and rolled so it
 * clears the plank, the ground and the chute's walls (`CHARACTER.pose.postures.lowSeatSword`).
 */
function swingSwordBack(out: Pose, t: number): void {
  const { backDeg, yawDeg, rollDeg } = POSTURE_DEG.lowSeatSword;
  out.sword.x = mix(out.sword.x, degToRad(backDeg), t);
  out.sword.y = mix(out.sword.y, degToRad(yawDeg), t);
  out.sword.z = mix(out.sword.z, degToRad(rollDeg), t);
}

/**
 * Sitting, riding a swing or a seesaw, crouching to pet, climbing, hanging, sliding and the gym's
 * exercises (a pull-up, a bench press, a sit-up), mixed over
 * the standing pose by `postureBlend`. The legs fold (the hips then sink by themselves, see below);
 * a sitter's hands rest on the lap, hold the swing's chains or the seesaw's handle; a crouching one
 * leans in and strokes with the right hand.
 */
function applyPosture(params: PoseParams, posture: Posture, t: number, out: Pose): void {
  if (posture === "stand" || t === 0) return;
  if (posture === "crouch") {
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
  if (posture === "climb") return applyClimb(params, out, t);
  if (posture === "hang") return applyHang(params, out, t);
  if (posture === "slide") return applySlide(out, t);
  if (posture === "pullup") return applyPullup(params, out, t);
  if (posture === "benchPress") return applyBenchPress(params, out, t);
  if (posture === "situp") return applySitup(params, out, t);
  if (GYM_EXTRA.has(posture)) return applyGymPosture(params, posture, out, t);
  if (posture === "astride") return applyAstride(out, t);
  const sit = POSTURE_DEG.sit;
  // On the low seat of a seesaw the knees come up and the legs straddle the plank.
  const legs = posture === "seesaw" ? POSTURE_DEG.seesawLegs : sit;
  towards(out.thighL, degToRad(legs.thighDeg), t);
  towards(out.thighR, degToRad(legs.thighDeg), t);
  towards(out.shinL, degToRad(legs.shinDeg), t);
  towards(out.shinR, degToRad(legs.shinDeg), t);
  if (posture === "seesaw") {
    const straddle = degToRad(POSTURE_DEG.seesawLegs.spreadDeg);
    out.thighL.z = mix(out.thighL.z, straddle, t);
    out.thighR.z = mix(out.thighR.z, -straddle, t);
    swingSwordBack(out, t);
  }
  const holds = posture === "swing" || posture === "seesaw" || posture === "sitHold";
  const arms =
    posture === "swing"
      ? POSTURE_DEG.swingArms
      : posture === "seesaw" || posture === "sitHold"
        ? POSTURE_DEG.seesawArms
        : sit;
  towards(out.upperArmL, degToRad(arms.upperArmDeg), t);
  towards(out.upperArmR, degToRad(arms.upperArmDeg), t);
  towards(out.forearmL, degToRad(arms.forearmDeg), t);
  towards(out.forearmR, degToRad(arms.forearmDeg), t);
  if (holds) {
    const spread = degToRad(
      posture === "swing" ? POSTURE_DEG.swingArms.armOutDeg : POSTURE_DEG.seesawArms.armOutDeg,
    );
    out.upperArmL.z = mix(out.upperArmL.z, spread, t);
    out.upperArmR.z = mix(out.upperArmR.z, -spread, t);
  }
}

export { legForward, legReach } from "./limbs";

/** Hip joint height above the root for a seated posture (model space): the sitter's seat lies there. */
const HIPS_JOINT_Y = ADVENTURER_JOINTS.find((joint) => joint.name === "hips")?.at.y ?? 0;

/**
 * How high the hip joint is above the character's root while sliding (model space): the legs are
 * straight out, so the sitter's seat is this high over the soles' level. A seat on a chute lies
 * this far below the root along the body's own up.
 */
export function slideHipHeightM(): number {
  return hipAboveRootM(POSTURE_DEG.slide);
}

/**
 * How high the hip joint is above the root of a rider on a seesaw (model space): the knees are up,
 * the soles at the root's level. The rider's hips sit on the seat, its root this far below it.
 */
export function seesawHipHeightM(): number {
  return hipAboveRootM(POSTURE_DEG.seesawLegs);
}

/**
 * How high the hip joint is above the root of a rider astride a horse (model space): the knees
 * hang bent, the rider's root this far below its hips.
 */
export function astrideHipHeightM(): number {
  return hipAboveRootM({
    thighDeg: POSTURE_DEG.astride.thighDeg,
    shinDeg: POSTURE_DEG.astride.shinDeg,
  });
}

/** The hip joint above the soles' level once the hips have sunk to the legs' reach (model space). */
function hipAboveRootM(legs: { thighDeg: number; shinDeg: number }): number {
  return legReach(degToRad(legs.thighDeg), degToRad(legs.shinDeg)) + HIPS_JOINT_Y - LEG_M;
}
