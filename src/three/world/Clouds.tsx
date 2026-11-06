import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group, Mesh } from "three";

import { QUALITY, type QualityTier } from "@/config/quality";
import { MAX_FRAME_DT_S } from "@/config/scene";

import { createClouds } from "../builders/createClouds";
import { useReducedMotion } from "../core/useReducedMotion";
import type { MaterialSet } from "../materials/createMaterialSet";
import { cloudDriftAngle } from "./cloudDrift";
import { skySunArcAngleDeg } from "./sunDirection";

export interface CloudsProps {
  /** The tier the world was built for, not the live one. */
  tier: QualityTier;
  /** The shared material set: the clouds use its fogged, unlit `cloud` material. */
  materials: MaterialSet;
}

/**
 * The sky's clouds: one merged mesh (one draw call) that swings slowly back and forth around the
 * plaza. The count comes from the tier the world was built for (`useResourceTier`): it does not
 * follow the frame rate (a sky that pops on every automatic tier change would be worse than a few
 * clouds more), only a tier the visitor locked. The mesh owns its geometry; the
 * material belongs to the shared set. The swing runs on its own accumulated clock (clamped by
 * `MAX_FRAME_DT_S`) and stands still under reduced motion.
 */
export function Clouds({ tier, materials }: CloudsProps) {
  const count = QUALITY[tier].cloudCount;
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
