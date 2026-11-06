import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { BufferGeometry, Group, Mesh, Object3D } from "three";

import { FOUNTAIN_JETS } from "@/config/flora";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";

import { CASTLE_FLAGS_MESH, castleFlagAmplitude } from "../builders/createCastleIsland";
import { FOUNTAIN_JETS_MESH } from "../builders/createFountain";
import { updateFlagWave } from "../builders/parts/waveFlag";
import { useReducedMotion } from "../core/useReducedMotion";

export interface WorldMotionProps {
  /** The built world: its castle flags and fountain jets are animated. */
  world: Group;
}

/**
 * Small ambient motion of the world: the castle flags wave (a few hundred vertices re-evaluated per
 * frame) and the fountain jets pulse (one scale). Own accumulated time, nothing allocated per frame,
 * nothing at all under reduced motion (the flags keep the wave they were built with). Renders nothing.
 */
export function WorldMotion({ world }: WorldMotionProps) {
  const flags = useRef<BufferGeometry | null>(null);
  const jets = useRef<Object3D | null>(null);
  const time = useRef(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const castle = world.getObjectByName(CASTLE_FLAGS_MESH);
    flags.current = castle ? (castle as Mesh).geometry : null;
    jets.current = world.getObjectByName(FOUNTAIN_JETS_MESH) ?? null;
    return () => {
      flags.current = null;
      jets.current = null;
    };
  }, [world]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    time.current += Math.min(delta, MAX_FRAME_DT_S);
    if (flags.current) updateFlagWave(flags.current, castleFlagAmplitude(), time.current);
    if (jets.current) {
      const { amplitude, speed } = FOUNTAIN_JETS.pulse;
      jets.current.scale.y = 1 + Math.sin(time.current * speed) * amplitude;
    }
  }, FRAME_PRIORITY.ambient);

  return null;
}
