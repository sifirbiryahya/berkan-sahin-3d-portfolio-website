import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { BufferGeometry, Group, Mesh, Object3D } from "three";

import { FOUNTAIN_JETS } from "@/config/flora";
import { PLAYGROUND_MOTION, PLAYGROUND_NAMES, SWING_SET } from "@/config/playground";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { degToRad } from "@/lib/geometry";

import { CASTLE_FLAGS_MESH, castleFlagAmplitude } from "../builders/createCastleIsland";
import { FOUNTAIN_JETS_MESH } from "../builders/createFountain";
import { updateFlagWave } from "../builders/parts/waveFlag";
import { useReducedMotion } from "../core/useReducedMotion";
import type { DistrictState } from "./districtState";

export interface WorldMotionProps {
  /** The built world: its castle flags and fountain jets are animated. */
  world: Group;
  /** The districts built so far: the swings stand in the park, built after the square. */
  districts: DistrictState;
}

/** The swing seats of the playground (pivots), in seat order. */
function findSwingSeats(world: Group): Object3D[] {
  return Array.from({ length: SWING_SET.seats.count }, (_, index) =>
    world.getObjectByName(PLAYGROUND_NAMES.swingSeat(index)),
  ).filter((seat): seat is Object3D => seat !== undefined);
}

/**
 * Ease each seat towards its sway at `time` (seconds) over `dt`, or let it hang straight down at
 * once (`time` null: reduced motion). Easing (not setting) lets a seat that was just ridden swing
 * out of the ride's wide arc instead of jumping to the breeze.
 */
function swaySwings(seats: readonly Object3D[], time: number | null, dt: number): void {
  const { amplitudeDeg, speed, phaseStep, settlePerS } = PLAYGROUND_MOTION.swing;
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
 * Small ambient motion of the world: the castle flags wave (a few hundred vertices re-evaluated per
 * frame), the fountain jets pulse (one scale) and the empty swings sway a little (one rotation
 * each). Own accumulated time, nothing allocated per frame, nothing at all under reduced motion
 * (the flags keep the wave they were built with, the swings hang still). Renders nothing.
 */
export function WorldMotion({ world, districts }: WorldMotionProps) {
  const flags = useRef<BufferGeometry | null>(null);
  const jets = useRef<Object3D | null>(null);
  const swings = useRef<Object3D[]>([]);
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
    };
  }, [world]);

  useFrame((_, delta) => {
    // A district was built or torn down: its swings may have come or gone.
    if (seenRevision.current !== districts.revision) {
      seenRevision.current = districts.revision;
      swings.current = findSwingSeats(world);
    }
    if (reducedMotion) {
      // Swings hang still (a seat may have been mid-sway when the setting changed).
      swaySwings(swings.current, null, 0);
      return;
    }
    time.current += Math.min(delta, MAX_FRAME_DT_S);
    if (flags.current) updateFlagWave(flags.current, castleFlagAmplitude(), time.current);
    if (jets.current) {
      const { amplitude, speed } = FOUNTAIN_JETS.pulse;
      jets.current.scale.y = 1 + Math.sin(time.current * speed) * amplitude;
    }
    swaySwings(swings.current, time.current, Math.min(delta, MAX_FRAME_DT_S));
  }, FRAME_PRIORITY.ambient);

  return null;
}
