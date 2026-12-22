import { MathUtils, Quaternion, Vector3 } from "three";

import { ADVENTURER_JOINTS, ADVENTURER_LEG } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import {
  GYM_PLATFORM,
  GYM_TRANSITION,
  itemPointInto,
  type MovingPart,
  type Station,
} from "@/config/gym";
import { degToRad, type Vec3 } from "@/lib/geometry";

import {
  armTo,
  legForward,
  legReach,
  legTo,
  type ArmAngles,
  type LegAngles,
} from "../../character/limbs";
import {
  createPose,
  createPoseParams,
  poseAt,
  type Euler3,
  type Pose,
  type PoseParams,
} from "../../character/pose";
import { handsOf, pointFromShoulder, stationHands } from "./hands";
import { POSTURE_OF_STATION, stationBody } from "./place";
import { entryYaw, walkPlace, type ExerciseStage, type GettingOn } from "./stage";

/**
 * The body on a station from the first step towards it to the last one away (`stage.ts`): where it
 * is and how it is posed at any moment, as pure functions of the stage and the repetition. Sitting
 * down keeps the feet where they stand and lowers the hips onto the seat; taking hold of a weight
 * starts with the hands where it lies. The frame loop (the mount, the bones, the parts in the
 * hands) and the tests read the same functions. No allocation per call once a station was used.
 */

/** A moment on a station. */
export interface ExerciseMoment {
  stage: ExerciseStage;
  /** How far through the repetition, 0..1. */
  amount: number;
  /** How far round the cardio's legs are, radians. */
  cycle: number;
}

const SCALE = CHARACTER.scale;
const POSE = CHARACTER.pose.postures;
const LEG_M = ADVENTURER_LEG.thighM + ADVENTURER_LEG.shinM;
const jointY = (name: string): number =>
  ADVENTURER_JOINTS.find((joint) => joint.name === name)?.at.y ?? 0;
const HIPS_M = jointY("hips");
const ANKLE_M = jointY("footL");
/** The hips joint over the soles, as drawn. */
const HIPS_DRAWN_M = HIPS_M * SCALE;
const UP = new Vector3(0, 1, 0);

const POSE_PARTS = Object.keys(createPose()) as (keyof Pose)[];

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const smooth = (t: number): number => MathUtils.smoothstep(t, 0, 1);

function mixEuler(a: Euler3, b: Euler3, t: number, out: Euler3): void {
  out.x = mix(a.x, b.x, t);
  out.y = mix(a.y, b.y, t);
  out.z = mix(a.z, b.z, t);
}

/** Every joint between two poses. `out` may be one of them. */
function mixPose(a: Pose, b: Pose, t: number, out: Pose): Pose {
  for (let i = 0; i < POSE_PARTS.length; i += 1) {
    const part = POSE_PARTS[i];
    if (part) mixEuler(a[part], b[part], t, out[part]);
  }
  return out;
}

/** The feet of a standing body stay on the floor under its root, whatever its legs do. */
function plant(pose: Pose): void {
  const reach = Math.max(
    legReach(pose.thighL.x, pose.shinL.x),
    legReach(pose.thighR.x, pose.shinR.x),
  );
  pose.hipsOffset.y = reach - LEG_M;
  pose.hipsOffset.z = -legForward(pose.thighL.x, pose.shinL.x);
}

const exerciseParams = createPoseParams();

/** The exercise's own pose at a point of the repetition. */
function repetitionPose(
  station: Station,
  amount: number,
  cycle: number,
  grip: number,
  out: Pose,
): Pose {
  exerciseParams.posture = POSTURE_OF_STATION[station.kind];
  exerciseParams.postureBlend = 1;
  exerciseParams.exerciseRep = amount;
  exerciseParams.exerciseCycle = cycle;
  exerciseParams.exerciseGrip = grip;
  return poseAt(exerciseParams, out);
}

const legs: LegAngles = { thigh: 0, shin: 0 };

/**
 * Sitting down, `t` of the way: the legs reach from the hips to where the feet stand, the torso
 * leans forwards on the way and is upright on the seat, the hands go to the lap.
 */
function seatPose(station: Station, t: number, out: Pose): Pose {
  const { stand } = station.entry;
  const seat = station.root.local;
  const back = (Math.hypot(seat.x - stand.x, seat.z - stand.z) / SCALE) * t;
  const down = mix(HIPS_M, (seat.y - GYM_PLATFORM.lift) / SCALE, t) - ANKLE_M;
  legTo(back, down, legs);
  const p = POSE.takeSeat;
  for (let i = 0; i < POSE_PARTS.length; i += 1) {
    const part = POSE_PARTS[i];
    if (part) mixEuler(REST, REST, 0, out[part]);
  }
  out.thighL.x = out.thighR.x = legs.thigh;
  out.shinL.x = out.shinR.x = legs.shin;
  out.footL.x = out.footR.x = -(legs.thigh + legs.shin);
  const lean = Math.sin(Math.PI * t) * degToRad(p.leanDeg);
  out.torso.x = lean;
  out.head.x = -lean * p.headCounter;
  out.upperArmL.x = out.upperArmR.x = degToRad(p.upperArmDeg) * t - lean;
  out.forearmL.x = out.forearmR.x = degToRad(p.forearmDeg) * t;
  return out;
}

const REST: Euler3 = { x: 0, y: 0, z: 0 };
/** The elbows' way while the hands go to a weight that lies still: out and back. */
const REACH_ELBOW: Vec3 = { x: 0.7, y: -0.4, z: -0.6 };

/** What a station needs only once: the pose that takes hold of the weight, and where the body starts. */
interface Taking {
  /** The hands on the weight where it rests (null: the exercise's first pose already holds it). */
  reach: Pose | null;
  /** How far behind its place (the item's z) the body starts, under the bar on its hooks. */
  underZ: number;
}

const takings = new Map<string, Taking>();
const position = new Vector3();
const quaternion = new Quaternion();
const left = new Vector3();
const right = new Vector3();
const target = new Vector3();
const arm: ArmAngles = { x: 0, y: 0, z: 0, elbow: 0 };
const point: Vec3 = { x: 0, y: 0, z: 0 };

/** Where the left hand takes a part that rests: the part itself, or its end of a bar. */
function leftGripAt(station: Station, part: MovingPart, halfWidthM: number): Vector3 {
  const across = part.motion.kind === "hands" && part.motion.hand !== "both" ? 0 : halfWidthM;
  itemPointInto(station.item, { x: part.rest.x + across, y: part.rest.y, z: part.rest.z }, point);
  return target.set(point.x, point.y, point.z);
}

function takingOf(station: Station): Taking {
  const known = takings.get(station.id);
  if (known) return known;
  const taking: Taking = { reach: null, underZ: 0 };
  const { reach, under } = station.entry;
  const part = station.moving.find(
    (candidate) => candidate.motion.kind !== "hands" || candidate.motion.hand !== "right",
  );
  stationHands(station, 0, left, right);
  if (part && under) {
    // Where the hands hold the bar against where its hooks are, along the item's z.
    const yaw = degToRad(station.item.yawDeg);
    itemPointInto(station.item, part.rest, point);
    const dx = point.x - (left.x + right.x) / 2;
    const dz = point.z - (left.z + right.z) / 2;
    taking.underZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  }
  if (part && reach) {
    const pose = repetitionPose(station, 0, 0, 0, createPose());
    pose.torso.x = degToRad(reach.torsoDeg);
    if (reach.thighDeg !== undefined && reach.shinDeg !== undefined) {
      pose.thighL.x = pose.thighR.x = degToRad(reach.thighDeg);
      pose.shinL.x = pose.shinR.x = degToRad(reach.shinDeg);
      pose.footL.x = pose.footR.x = -(pose.thighL.x + pose.shinL.x);
      plant(pose);
    }
    const halfWidthM = left.distanceTo(right) / 2;
    stationBody(station, 0, position, quaternion);
    pointFromShoulder(pose, position, quaternion, leftGripAt(station, part, halfWidthM));
    armTo(target, REACH_ELBOW, arm);
    for (const [upper, fore, side] of [
      [pose.upperArmL, pose.forearmL, 1],
      [pose.upperArmR, pose.forearmR, -1],
    ] as const) {
      upper.x = arm.x;
      upper.y = arm.y * side;
      upper.z = arm.z * side;
      fore.x = arm.elbow;
      fore.y = 0;
      fore.z = 0;
    }
    taking.reach = pose;
  }
  takings.set(station.id, taking);
  return taking;
}

/** The step out from under the hooks: one stride of the legs over the repetition's first pose. */
function stepOut(t: number, out: Pose): void {
  const { thighDeg, kneeDeg } = GYM_TRANSITION.stepOut;
  const stride = Math.sin(Math.PI * 2 * t);
  out.thighL.x -= degToRad(thighDeg) * stride;
  out.thighR.x += degToRad(thighDeg) * stride;
  out.shinL.x += degToRad(kneeDeg) * Math.max(0, stride);
  out.shinR.x += degToRad(kneeDeg) * Math.max(0, -stride);
  const reach = Math.max(legReach(out.thighL.x, out.shinL.x), legReach(out.thighR.x, out.shinR.x));
  out.hipsOffset.y = reach - LEG_M;
}

const from = createPose();
const to = createPose();
const standing: PoseParams = createPoseParams();
/** The share of sitting down over which the walk's last pose goes over into it. */
const SIT_BLEND_SHARE = 0.3;

/**
 * How the body is posed at a moment on a station. `free` is how it would stand or walk by itself
 * (the walk's phase and speed, the breathing): the pose starts from it.
 */
export function exercisePose(
  station: Station,
  moment: ExerciseMoment,
  free: PoseParams,
  out: Pose,
): Pose {
  const { kind, t } = moment.stage;
  if (kind === "repeat") return repetitionPose(station, moment.amount, moment.cycle, 1, out);
  if (kind === "grip") {
    const { reach } = takingOf(station);
    const eased = smooth(t);
    repetitionPose(station, 0, moment.cycle, eased, to);
    if (reach) {
      mixPose(reach, to, eased, out);
      if (station.root.family === "standing") plant(out);
    } else {
      mixPose(to, to, 0, out);
    }
    if (station.entry.under) stepOut(t, out);
    return out;
  }
  Object.assign(standing, free);
  standing.posture = "stand";
  standing.postureBlend = 0;
  standing.fromPosture = "stand";
  standing.mounted = false;
  if (kind === "walk") return poseAt(standing, out);
  if (kind === "sit") {
    poseAt(standing, from);
    seatPose(station, smooth(t), to);
    return mixPose(from, to, smooth(Math.min(1, t / SIT_BLEND_SHARE)), out);
  }
  const { reach } = takingOf(station);
  if (station.entry.mount === "sit") seatPose(station, 1, from);
  else poseAt(standing, from);
  const first = reach ?? repetitionPose(station, 0, moment.cycle, 0, to);
  mixPose(from, first, smooth(t), out);
  if (station.root.family === "standing") plant(out);
  return out;
}

const place = { x: 0, z: 0, yaw: 0 };
const settledTurn = new Quaternion();
const entryTurn = new Quaternion();
const up = new Vector3();
const hips = new Vector3();
const seatHips = new Vector3();

/** The settled body as it takes hold of the weight: its place, or under the bar's hooks. */
function takingBody(station: Station, share: number, at: Vector3, turn: Quaternion): void {
  stationBody(station, 0, at, turn);
  const { underZ } = takingOf(station);
  if (underZ === 0) return;
  const yaw = degToRad(station.item.yawDeg);
  at.x += Math.sin(yaw) * underZ * share;
  at.z += Math.cos(yaw) * underZ * share;
}

/** How high the ground is under the walk's end (the treadmill's deck), as the body steps up. */
function stepUpM(station: Station, leftM: number): number {
  if (station.entry.mount !== "step" || station.root.family !== "standing") return 0;
  return station.root.local.y * smooth(1 - Math.min(1, leftM / GYM_TRANSITION.stepUpM));
}

/** How far along its walk the body is, metres. */
export function walkedM(getting: GettingOn, stage: ExerciseStage): number {
  return getting.walkM * (stage.kind === "walk" ? smooth(stage.t) : 1);
}

/** The hips over the feet where the body sits down from. */
function standHips(getting: GettingOn, out: Vector3): Vector3 {
  walkPlace(getting, getting.walkM, place);
  return out.set(place.x, HIPS_DRAWN_M, place.z);
}

/**
 * Where the body's root is at a moment on a station and how it is turned. `yaw` is the way it faces
 * while it still stands on its feet (it turns as it walks, so the caller keeps it).
 */
export function exerciseBody(
  getting: GettingOn,
  moment: ExerciseMoment,
  yaw: number,
  at: Vector3,
  turn: Quaternion,
): void {
  const { station } = getting;
  const { kind, t } = moment.stage;
  if (kind === "repeat") {
    stationBody(station, moment.amount, at, turn);
    return;
  }
  if (kind === "grip") {
    takingBody(station, 1 - smooth(t), at, turn);
    return;
  }
  entryTurn.setFromAxisAngle(UP, yaw);
  if (kind === "walk") {
    const done = walkedM(getting, moment.stage);
    walkPlace(getting, done, place);
    at.set(place.x, stepUpM(station, getting.walkM - done), place.z);
    turn.copy(entryTurn);
    return;
  }
  const { local } = station.root;
  itemPointInto(station.item, local, point);
  seatHips.set(point.x, local.y, point.z);
  if (kind === "sit") {
    standHips(getting, hips).lerp(seatHips, smooth(t));
    at.copy(hips);
    at.y -= HIPS_DRAWN_M;
    turn.copy(entryTurn);
    return;
  }
  takingBody(station, 1, at, settledTurn);
  const eased = smooth(t);
  turn.slerpQuaternions(entryTurn, settledTurn, eased);
  if (station.entry.mount === "sit") {
    // The hips are on the seat already: the body turns and leans about them.
    at.copy(seatHips).addScaledVector(up.copy(UP).applyQuaternion(turn), -HIPS_DRAWN_M);
    return;
  }
  walkPlace(getting, getting.walkM, place);
  hips.set(place.x, stepUpM(station, 0), place.z);
  at.lerpVectors(hips, at, eased);
  at.y += (station.entry.overM ?? 0) * Math.sin(Math.PI * eased);
}

/** Which way a body on its feet should face: along its walk, or, at the walk's end, as the entry asks. */
export function facingOnTheWay(getting: GettingOn, stage: ExerciseStage, leaving: boolean): number {
  if (stage.kind !== "walk") return entryYaw(getting.station);
  const done = walkedM(getting, stage);
  if (!leaving && getting.walkM - done < GYM_TRANSITION.turnShareM) {
    return entryYaw(getting.station);
  }
  walkPlace(getting, done, place);
  return leaving ? place.yaw + Math.PI : place.yaw;
}

const handPose = createPose();

/** Both hands in the world at a moment of taking hold or of the repetition (the body as `exerciseBody` has it). */
export function exerciseHands(
  getting: GettingOn,
  moment: ExerciseMoment,
  outLeft: Vector3,
  outRight: Vector3,
): void {
  exercisePose(getting.station, moment, standing, handPose);
  exerciseBody(getting, moment, 0, position, quaternion);
  handsOf(handPose, position, quaternion, outLeft, outRight);
}
