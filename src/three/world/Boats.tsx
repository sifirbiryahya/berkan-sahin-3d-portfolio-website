import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group, Object3D } from "three";

import { BOAT_MOTION, FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { BOATS } from "@/config/scenery";
import { SEA_LEVEL } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { useReducedMotion } from "../core/useReducedMotion";

export interface BoatsProps {
  /** The built world; its "sailboat:<n>" groups are the boats. */
  world: Group;
}

/**
 * Makes the sailing ships bob, pitch, roll and swing a little at anchor. Each has its own phase and
 * the bigger ones move less. No allocation per frame; nothing moves under reduced motion.
 * Renders nothing itself.
 */
export function Boats({ world }: BoatsProps) {
  const boats = useRef<Object3D[]>([]);
  const time = useRef(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    boats.current = BOATS.flatMap((_, index) => {
      const boat = world.getObjectByName(`sailboat:${index}`);
      if (!boat) return [];
      // Yaw outermost, so the roll stays about the boat's own length axis.
      boat.rotation.order = "YXZ";
      return [boat];
    });
  }, [world]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    time.current += Math.min(delta, MAX_FRAME_DT_S);
    const list = boats.current;
    for (let i = 0; i < list.length; i += 1) {
      const boat = list[i];
      const spot = BOATS[i];
      if (!boat || !spot) continue;
      const phase = i * BOAT_MOTION.phaseStep;
      // Bigger ships ride the swell more calmly.
      const calm = 1 / spot.scale;
      const t = time.current;
      boat.position.y =
        SEA_LEVEL + Math.sin(t * BOAT_MOTION.bobSpeed + phase) * BOAT_MOTION.bobAmplitude * calm;
      boat.rotation.z =
        Math.sin(t * BOAT_MOTION.rollSpeed + phase) * BOAT_MOTION.pitchAmplitude * calm;
      boat.rotation.x =
        Math.sin(t * BOAT_MOTION.rollSpeed * BOAT_MOTION.rollRatio + phase) *
        BOAT_MOTION.rollAmplitude *
        calm;
      boat.rotation.y =
        degToRad(spot.yawDeg) +
        Math.sin(t * BOAT_MOTION.swaySpeed + phase) * degToRad(BOAT_MOTION.swayDeg);
    }
  }, FRAME_PRIORITY.ambient);

  return null;
}
