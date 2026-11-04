import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";

import { LIGHTING } from "@/config/lighting";
import { QUALITY, type QualityTier } from "@/config/quality";

import { sunDirection } from "./sunDirection";

export interface LightingProps {
  tier: QualityTier;
}

/**
 * Exactly two lights: the warm low sun (with a static shadow over the plaza when the quality tier
 * has shadows) and a hemisphere fill. The shadow is rendered once (`autoUpdate` is off on the
 * canvas; ReadySignal and the context-restore handler ask for the update).
 */
export function Lighting({ tier }: LightingProps) {
  const { sun, hemisphere, shadow } = LIGHTING;
  const mapSize = QUALITY[tier].shadowMapSize;
  const getState = useThree((state) => state.get);
  // The shadow is static (autoUpdate is off): a light with a new map size has an empty shadow map
  // until one update is requested.
  useEffect(() => {
    getState().gl.shadowMap.needsUpdate = true;
  }, [getState, mapSize]);
  const position = useMemo(
    () => sunDirection().multiplyScalar(shadow.lightDistance).toArray(),
    [shadow.lightDistance],
  );

  return (
    <>
      <directionalLight
        // A new map size needs a new light.
        key={mapSize}
        color={sun.color}
        intensity={sun.intensity}
        position={position}
        castShadow={mapSize > 0}
        shadow-mapSize={[mapSize, mapSize]}
        shadow-camera-left={-shadow.extent}
        shadow-camera-right={shadow.extent}
        shadow-camera-top={shadow.extent}
        shadow-camera-bottom={-shadow.extent}
        shadow-camera-near={shadow.near}
        shadow-camera-far={shadow.far}
        shadow-bias={shadow.bias}
        shadow-normalBias={shadow.normalBias}
      />
      <hemisphereLight args={[hemisphere.skyColor, hemisphere.groundColor, hemisphere.intensity]} />
    </>
  );
}
