import { degToRad, type Vec3 } from "@/lib/geometry";

import { ADVENTURER_JOINTS } from "../adventurer";
import { CHARACTER } from "../character";
import { HIPS_Y_M, SHOULDER_Y_M } from "../park/fit";
import { machineLocal, mixRep, seatedHips, type RepRange } from "./fit";
import { GYM_MODEL_FIT, type ModelPoint } from "./machines";

/**
 * How the body and a machine's moving part go together (stage 16D): the part turns on its own hinge
 * (or slides on its rail), and the hands, the feet or the shins go where that carries the thing
 * they hold. Worked out from the points measured on the models (`GYM_MODEL_FIT`), in the body's own
 * frame: from the hips joint, model metres, x to the body's left, y up along it, z in front of it.
 * The poses (`gymPostures.ts`) and the parts (`life/exercise/parts.ts`) read the same numbers, so
 * the pad cannot stay behind when the leg moves. The functions called every frame write into `out`.
 */

const FIT = GYM_MODEL_FIT;
const SCALE = CHARACTER.scale;

/** A model point of a machine in the frame of the body seated on it, pitched by `pitchDeg`. */
function inBody(machineId: string, seat: ModelPoint, pitchDeg: number, point: ModelPoint): Vec3 {
  const hips = seatedHips(machineId, seat);
  const at = machineLocal(machineId, point);
  const pitch = degToRad(pitchDeg);
  const up = (at.y - hips.y) / SCALE;
  const front = (at.z - hips.z) / SCALE;
  return {
    x: (at.x - hips.x) / SCALE,
    y: up * Math.cos(pitch) + front * Math.sin(pitch),
    z: front * Math.cos(pitch) - up * Math.sin(pitch),
  };
}

/** `point` turned about `hinge` by `rad` round the body's x axis (positive: the top goes forwards). */
function turnedAboutX(point: Vec3, hinge: Vec3, rad: number, out: Vec3): Vec3 {
  const y = point.y - hinge.y;
  const z = point.z - hinge.z;
  out.x = point.x;
  out.y = hinge.y + y * Math.cos(rad) - z * Math.sin(rad);
  out.z = hinge.z + y * Math.sin(rad) + z * Math.cos(rad);
  return out;
}

const TORSO_UP_M =
  (ADVENTURER_JOINTS.find((joint) => joint.name === "torso")?.at.y ?? HIPS_Y_M) - HIPS_Y_M;
const SHOULDER_X_M = ADVENTURER_JOINTS.find((joint) => joint.name === "upperArmL")?.at.x ?? 0;

/**
 * A point of the body's frame seen from the left shoulder, in the frame of a torso that leans
 * forwards by `torsoRad`: what the arm has to reach (`armTo`).
 */
export function fromShoulder(point: Vec3, torsoRad: number, out: Vec3): Vec3 {
  const y = point.y - TORSO_UP_M;
  const z = point.z;
  out.x = point.x - SHOULDER_X_M;
  out.y = y * Math.cos(torsoRad) + z * Math.sin(torsoRad) - (SHOULDER_Y_M - HIPS_Y_M - TORSO_UP_M);
  out.z = z * Math.cos(torsoRad) - y * Math.sin(torsoRad);
  return out;
}

const PEC = {
  hinge: inBody("pec-deck", FIT.pecDeck.seat, 0, FIT.pecDeck.hingeLeft),
  pad: inBody("pec-deck", FIT.pecDeck.seat, 0, { ...FIT.pecDeck.padLeft, y: FIT.pecDeck.gripY }),
};

/** The pec deck: the left hand, its forearm against the back of the pad as the arm swings in. */
export function pecGrip(amount: number, out: Vec3): Vec3 {
  const swing = degToRad(mixRep(FIT.pecDeck.deg, amount));
  const x = PEC.pad.x - PEC.hinge.x;
  const z = PEC.pad.z - FIT.pecDeck.behindPadM - PEC.hinge.z;
  out.x = PEC.hinge.x + x * Math.cos(swing) - z * Math.sin(swing);
  out.y = PEC.pad.y;
  out.z = PEC.hinge.z + x * Math.sin(swing) + z * Math.cos(swing);
  return out;
}

const ROW = {
  hinge: inBody("seated-row", FIT.seatedRow.seat, 0, FIT.seatedRow.hinge),
  grip: inBody("seated-row", FIT.seatedRow.seat, 0, FIT.seatedRow.gripLeft),
};

/** The seated row: the left handle on its arm, pulled towards the chest. */
export function rowGrip(amount: number, out: Vec3): Vec3 {
  return turnedAboutX(ROW.grip, ROW.hinge, degToRad(mixRep(FIT.seatedRow.deg, amount)), out);
}

const PRESS_PITCH_DEG = -FIT.legPress.reclineDeg;
const PRESS = {
  plate: inBody("leg-press", FIT.legPress.seat, PRESS_PITCH_DEG, FIT.legPress.plate),
  grip: inBody("leg-press", FIT.legPress.seat, PRESS_PITCH_DEG, FIT.legPress.gripLeft),
};
/** The ankle joint over the sole (model metres): the foot's joint over the root. */
const ANKLE_M = ADVENTURER_JOINTS.find((joint) => joint.name === "footL")?.at.y ?? 0;

/** The leg press's sled along its rail, metres from where it stands: let go 0, held (`grip`) as the repetition says. */
export function pressSlideM(amount: number, grip: number): number {
  return mixRep(FIT.legPress.slideM, amount) * grip;
}

/** The leg press: the ankles, the soles flat on the plate wherever the sled is. */
export function pressAnkle(amount: number, grip: number, out: Vec3): Vec3 {
  out.x = 0;
  out.y = FIT.legPress.ankleUpM;
  out.z = PRESS.plate.z - FIT.legPress.plateHalfM - ANKLE_M + pressSlideM(amount, grip);
  return out;
}

/** The leg press's grips beside the seat (the left one). */
export const PRESS_GRIP: Readonly<Vec3> = PRESS.grip;

/** The leg machines: which lie on which side of the shin (in front of it, or under the calf). */
export type LegLever = "legExtension" | "legCurl";

const LEG_LEVER = {
  legExtension: legLever("leg-extension", "legExtension"),
  legCurl: legLever("leg-curl", "legCurl"),
} as const;

/** Between the axis of the shin and the roller's when they touch (half the boot's shaft and the roller). */
export const SHIN_TO_ROLLER_M = 0.116;

function legLever(machineId: string, kind: LegLever) {
  const fit = FIT[kind];
  const pitch = -fit.reclineDeg;
  return {
    hinge: inBody(machineId, fit.seat, pitch, fit.hinge),
    knee: inBody(machineId, fit.seat, pitch, fit.knee),
    roller: inBody(machineId, fit.seat, pitch, fit.roller),
    deg: fit.deg as RepRange,
  };
}

const rollerAt: Vec3 = { x: 0, y: 0, z: 0 };

/** Where the roller's axis is, in the body's frame (the tests compare it with the drawn shin). */
export function legRoller(kind: LegLever, amount: number, out: Vec3): Vec3 {
  const lever = LEG_LEVER[kind];
  return turnedAboutX(lever.roller, lever.hinge, degToRad(mixRep(lever.deg, amount)), out);
}

/** The thigh of a leg machine's user: from the hips to the knee on the machine's hinge (radians). */
export function legMachineThigh(kind: LegLever): number {
  const { knee } = LEG_LEVER[kind];
  return -Math.atan2(knee.z, -knee.y);
}

/** The knee's bend (radians) that keeps the shin on the roller: behind it (extension) or on it (curl). */
export function legMachineShin(kind: LegLever, amount: number): number {
  const { knee } = LEG_LEVER[kind];
  legRoller(kind, amount, rollerAt);
  const up = rollerAt.y - knee.y;
  const front = rollerAt.z - knee.z;
  const beside = Math.asin(Math.min(1, SHIN_TO_ROLLER_M / Math.hypot(up, front)));
  const side = kind === "legExtension" ? -1 : 1;
  const shin = Math.atan2(front, -up) + side * beside;
  return -shin - legMachineThigh(kind);
}

const BIKE = {
  axle: inBody("air-bike", FIT.airBike.seat, 0, FIT.airBike.axle),
  pedal: inBody("air-bike", FIT.airBike.seat, 0, FIT.airBike.pedalLeft),
  grip: inBody("air-bike", FIT.airBike.seat, 0, FIT.airBike.gripLeft),
};
/** The ankle over and behind the pedal: the ball of the foot is on it. */
const PEDAL_TO_ANKLE_M = { up: ANKLE_M + 0.015, back: 0.09 } as const;

/** The air bike's grips (the left one). */
export const BIKE_GRIP: Readonly<Vec3> = BIKE.grip;

/** An ankle on the bike with the cranks turned by `turnRad`; the right foot is half a turn on. */
export function pedalAnkle(turnRad: number, side: "left" | "right", out: Vec3): Vec3 {
  turnedAboutX(BIKE.pedal, BIKE.axle, side === "left" ? turnRad : turnRad + Math.PI, out);
  out.y += PEDAL_TO_ANKLE_M.up;
  out.z -= PEDAL_TO_ANKLE_M.back;
  return out;
}
