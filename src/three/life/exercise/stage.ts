import { GYM_TRANSITION, itemPointInto, type Station } from "@/config/gym";
import { degToRad, type Vec3 } from "@/lib/geometry";

/**
 * Getting onto a station of the gym, step by step: the character walks to the place it sits down
 * (or steps on) from, sits, swings round onto the machine, takes hold of the weight, and only then
 * repeats the exercise. One clock runs through the steps; getting off runs it backwards.
 */

export type StageKind = "walk" | "sit" | "settle" | "grip" | "repeat";

export interface ExerciseStage {
  kind: StageKind;
  /** How far through the stage, 0..1 (even; the pose and the body's path ease it). */
  t: number;
}

interface Point {
  x: number;
  z: number;
}

/** The way onto one station from where the character stands: its walk and how long each stage takes. */
export interface GettingOn {
  station: Station;
  /** The walk's corners in the world, from the character's place to the entry's `stand`. */
  path: readonly Point[];
  walkM: number;
  walkS: number;
  sitS: number;
  settleS: number;
  gripS: number;
  totalS: number;
}

/** Does taking hold of the weight take a moment of its own (a bar off its hooks, the sled let go)? */
function takesHold(station: Station): boolean {
  const { reach, under } = station.entry;
  return (
    reach !== undefined ||
    under === true ||
    station.moving.some((part) => part.motion.kind === "translate")
  );
}

/** Plans the way onto a station (once, when the character arrives at it). */
export function planGettingOn(station: Station, from: Point): GettingOn {
  const { entry } = station;
  const path: Point[] = [{ x: from.x, z: from.z }];
  for (const corner of [...(entry.via ?? []), entry.stand]) {
    const world: Vec3 = { x: 0, y: 0, z: 0 };
    itemPointInto(station.item, { x: corner.x, y: 0, z: corner.z }, world);
    path.push({ x: world.x, z: world.z });
  }
  let walkM = 0;
  for (let i = 1; i < path.length; i += 1) walkM += legM(path, i);
  const walkS = walkM / GYM_TRANSITION.walkMps;
  const sitS = entry.mount === "sit" ? GYM_TRANSITION.sitS : 0;
  const { settleS } = GYM_TRANSITION;
  const gripS = takesHold(station) ? GYM_TRANSITION.gripS : 0;
  return {
    station,
    path,
    walkM,
    walkS,
    sitS,
    settleS,
    gripS,
    totalS: walkS + sitS + settleS + gripS,
  };
}

/** The length of the walk's leg that ends at corner `index`. */
function legM(path: readonly Point[], index: number): number {
  const a = path[index - 1];
  const b = path[index];
  return a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
}

/** Which stage the clock is in and how far through it. Writes into `out`. */
export function stageAt(getting: GettingOn, clockS: number, out: ExerciseStage): ExerciseStage {
  let left = Math.max(0, clockS);
  const { walkS, sitS, settleS, gripS } = getting;
  if (left < walkS) return setStage(out, "walk", left / walkS);
  left -= walkS;
  if (left < sitS) return setStage(out, "sit", left / sitS);
  left -= sitS;
  if (left < settleS) return setStage(out, "settle", left / settleS);
  left -= settleS;
  if (left < gripS) return setStage(out, "grip", left / gripS);
  return setStage(out, "repeat", 1);
}

function setStage(out: ExerciseStage, kind: StageKind, t: number): ExerciseStage {
  out.kind = kind;
  out.t = t;
  return out;
}

/** Where the walk has got to after `doneM` metres of it, and which way that leg goes (radians). */
export function walkPlace(
  getting: GettingOn,
  doneM: number,
  out: { x: number; z: number; yaw: number },
): void {
  const { path } = getting;
  let left = Math.max(0, doneM);
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    if (!a || !b) continue;
    const length = legM(path, i);
    const last = i === path.length - 1;
    if (left > length && !last) {
      left -= length;
      continue;
    }
    const share = length === 0 ? 1 : Math.min(1, left / length);
    out.x = a.x + (b.x - a.x) * share;
    out.z = a.z + (b.z - a.z) * share;
    if (length > 0) out.yaw = Math.atan2(b.x - a.x, b.z - a.z);
    return;
  }
}

/** The way the body faces where it sits down or steps on, in the world (radians). */
export function entryYaw(station: Station): number {
  return degToRad(station.item.yawDeg + station.entry.facingDeg);
}
