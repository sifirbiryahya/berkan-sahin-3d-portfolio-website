import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group, Object3D } from "three";

import { BOAT_MOTION, MAX_FRAME_DT_S } from "@/config/scene";
import { BOATS } from "@/config/scenery";
import { SEA_LEVEL } from "@/config/world";

import { useReducedMotion } from "../core/useReducedMotion";

export interface BoatsProps {
  /** The built world; its "sailboat:<n>" groups are the boats. */
  world: Group;
}

/** Makes the sailboats bob and roll a little on the water. Renders nothing itself. */
export function Boats({ world }: BoatsProps) {
  const boats = useRef<Object3D[]>([]);
  const time = useRef(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    boats.current = BOATS.flatMap((_, index) => {
      const boat = world.getObjectByName(`sailboat:${index}`);
      return boat ? [boat] : [];
    });
  }, [world]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    time.current += Math.min(delta, MAX_FRAME_DT_S);
    const list = boats.current;
    for (let i = 0; i < list.length; i += 1) {
      const boat = list[i];
      if (!boat) continue;
      const phase = i * BOAT_MOTION.phaseStep;
      boat.position.y =
        SEA_LEVEL +
        Math.sin(time.current * BOAT_MOTION.bobSpeed + phase) * BOAT_MOTION.bobAmplitude;
      boat.rotation.z =
        Math.sin(time.current * BOAT_MOTION.rollSpeed + phase) * BOAT_MOTION.rollAmplitude;
    }
  });

  return null;
}
