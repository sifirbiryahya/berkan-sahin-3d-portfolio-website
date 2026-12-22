import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import {
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Group,
  type Mesh,
  type Object3D,
} from "three";

import { FOUNTAIN_JETS } from "@/config/flora";
import { GYM_MOTION, GYM_STATIONS } from "@/config/gym";
import { PARK_MOTION, PARK_NAMES, SEESAW_REST_TILT, SWING_SET } from "@/config/park";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { degToRad } from "@/lib/geometry";

import { CASTLE_FLAGS_MESH, castleFlagAmplitude } from "../builders/createCastleIsland";
import { FOUNTAIN_JETS_MESH } from "../builders/createFountain";
import { updateFlagWave } from "../builders/parts/waveFlag";
import { useReducedMotion } from "../core/useReducedMotion";
import { partRest, partRestTurn, settleStationPart } from "../life/exercise/parts";
import type { DistrictState } from "./districtState";

export interface WorldMotionProps {
  /** The built world: its castle flags and fountain jets are animated. */
  world: Group;
  /** The districts built so far: the swings and the seesaw stand in the park, built after the square. */
  districts: DistrictState;
  /** False while a room is shown: the square is out of sight and nothing in it moves. */
  active: boolean;
}

/** The swing seats of the playground (pivots), in seat order. */
function findSwingSeats(world: Group): Object3D[] {
  return Array.from({ length: SWING_SET.seats.count }, (_, index) =>
    world.getObjectByName(PARK_NAMES.swingSeat(index)),
  ).filter((seat): seat is Object3D => seat !== undefined);
}

/**
 * Ease each seat towards its sway at `time` (seconds) over `dt`, or let it hang straight down at
 * once (`time` null: reduced motion). Easing (not setting) lets a seat that was just ridden swing
 * out of the ride's wide arc instead of jumping to the breeze.
 */
function swaySwings(seats: readonly Object3D[], time: number | null, dt: number): void {
  const { amplitudeDeg, speed, phaseStep, settlePerS } = PARK_MOTION.swing;
  const k = 1 - Math.exp(-settlePerS * dt);
  for (let index = 0; index < seats.length; index += 1) {
    const seat = seats[index];
    // A seat someone rides is swung by the ride (squareLife), not by the breeze.
    if (!seat || seat.userData.occupied === true) continue;
    if (time === null) {
      seat.rotation.x = 0;
      continue;
    }
    const sway = Math.sin(time * speed + index * phaseStep) * degToRad(amplitudeDeg);
    seat.rotation.x += (sway - seat.rotation.x) * k;
  }
}

/**
 * Lets an empty seesaw settle back to its rest tilt (an end on the ground) after it was ridden,
 * or puts it there at once (`dt` null: reduced motion). A seesaw someone rides is rocked by the ride
 * (squareLife), not here.
 */
function settleSeesaw(plank: Object3D | null, dt: number | null): void {
  if (!plank || plank.userData.occupied === true) return;
  if (dt === null) {
    plank.rotation.z = SEESAW_REST_TILT;
    return;
  }
  const k = 1 - Math.exp(-PARK_MOTION.seesaw.settlePerS * dt);
  plank.rotation.z += (SEESAW_REST_TILT - plank.rotation.z) * k;
}

/** A moving part of a gym station found in the world, with where it rests. */
interface StationPart {
  pivot: Object3D;
  rest: Vector3;
  restTurn: Quaternion;
}

/** The moving parts of the gym's stations that are built (the gym may not be). */
function findStationParts(world: Group): StationPart[] {
  const found: StationPart[] = [];
  for (const station of GYM_STATIONS) {
    for (const part of station.moving) {
      const pivot = world.getObjectByName(part.name);
      if (!pivot) continue;
      found.push({
        pivot,
        rest: partRest(station, part, new Vector3()),
        restTurn: partRestTurn(station, part, new Quaternion()),
      });
    }
  }
  return found;
}

/**
 * Lets the gym's moving parts that were let go (mid-repetition) settle back to where they rest, or
 * puts them there at once (`dt` null: reduced motion). A part someone uses is moved by the exercise
 * (squareLife), not here.
 */
function settleStationParts(parts: readonly StationPart[], dt: number | null): void {
  const k = dt === null ? null : 1 - Math.exp(-GYM_MOTION.parts.settlePerS * dt);
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (part) settleStationPart(part.pivot, part.rest, part.restTurn, k);
  }
}

/**
 * Small ambient motion of the world: the castle flags wave (a few hundred vertices re-evaluated per
 * frame), the fountain jets pulse (one scale), the empty swings sway a little (one rotation
 * each), an empty seesaw settles to its rest tilt and a gym part that was let go returns to where it rests.
 * Own accumulated time, nothing allocated per frame, nothing at all under reduced motion
 * (the flags keep the wave they were built with, the swings hang still), nothing while `active` is
 * false (a room is shown). Renders nothing.
 */
export function WorldMotion({ world, districts, active }: WorldMotionProps) {
  const flags = useRef<BufferGeometry | null>(null);
  const jets = useRef<Object3D | null>(null);
  const swings = useRef<Object3D[]>([]);
  const seesaw = useRef<Object3D | null>(null);
  const stationParts = useRef<StationPart[]>([]);
  const time = useRef(0);
  const seenRevision = useRef(-1);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const castle = world.getObjectByName(CASTLE_FLAGS_MESH);
    flags.current = castle ? (castle as Mesh).geometry : null;
    jets.current = world.getObjectByName(FOUNTAIN_JETS_MESH) ?? null;
    seenRevision.current = -1;
    return () => {
      flags.current = null;
      jets.current = null;
      swings.current = [];
      seesaw.current = null;
      stationParts.current = [];
    };
  }, [world]);

  useFrame((_, delta) => {
    if (!active) return;
    // A district was built or torn down: its swings may have come or gone.
    if (seenRevision.current !== districts.revision) {
      seenRevision.current = districts.revision;
      swings.current = findSwingSeats(world);
      seesaw.current = world.getObjectByName(PARK_NAMES.seesawPlank) ?? null;
      stationParts.current = findStationParts(world);
    }
    if (reducedMotion) {
      // Swings hang still (a seat may have been mid-sway when the setting changed).
      swaySwings(swings.current, null, 0);
      settleSeesaw(seesaw.current, null);
      settleStationParts(stationParts.current, null);
      return;
    }
    time.current += Math.min(delta, MAX_FRAME_DT_S);
    if (flags.current) updateFlagWave(flags.current, castleFlagAmplitude(), time.current);
    if (jets.current) {
      const { amplitude, speed } = FOUNTAIN_JETS.pulse;
      jets.current.scale.y = 1 + Math.sin(time.current * speed) * amplitude;
    }
    swaySwings(swings.current, time.current, Math.min(delta, MAX_FRAME_DT_S));
    settleSeesaw(seesaw.current, Math.min(delta, MAX_FRAME_DT_S));
    settleStationParts(stationParts.current, Math.min(delta, MAX_FRAME_DT_S));
  }, FRAME_PRIORITY.ambient);

  return null;
}
