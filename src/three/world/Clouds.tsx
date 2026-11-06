import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Group, Mesh } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import { MAX_FRAME_DT_S } from "@/config/scene";

import { createClouds } from "../builders/createClouds";
import { useReducedMotion } from "../core/useReducedMotion";
import type { MaterialSet } from "../materials/createMaterialSet";
import { cloudDriftAngle } from "./cloudDrift";
import { skySunArcAngleDeg } from "./sunDirection";

export interface CloudsProps {
  tier: QualityTier;
  /** The shared material set: the clouds use its fogged, unlit `cloud` material. */
  materials: MaterialSet;
}

/**
 * The sky's clouds: one merged mesh (one draw call) that swings slowly back and forth around the
 * plaza. The count comes from the quality tier that is active when the scene mounts (like the
 * anisotropy: a later tier change must not make the sky pop). The mesh owns its geometry; the
 * material belongs to the shared set. The swing runs on its own accumulated clock (clamped by
 * `MAX_FRAME_DT_S`) and stands still under reduced motion.
 */
export function Clouds({ tier, materials }: CloudsProps) {
  const [count] = useState(() => QUALITY[tier].cloudCount);
  const clouds = useMemo<Mesh>(
    () => createClouds(count, materials, skySunArcAngleDeg()),
    [count, materials],
  );
  const ring = useRef<Group>(null);
  const time = useRef(0);
  const reducedMotion = useReducedMotion();

  // The geometry is freed when the scene goes away or the cloud count changes.
  useEffect(() => () => clouds.geometry.dispose(), [clouds]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    time.current += Math.min(delta, MAX_FRAME_DT_S);
    if (ring.current) ring.current.rotation.y = cloudDriftAngle(time.current);
  });

  return (
    <group ref={ring}>
      <primitive object={clouds} dispose={null} />
    </group>
  );
}
