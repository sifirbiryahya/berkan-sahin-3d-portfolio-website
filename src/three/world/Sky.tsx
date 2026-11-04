import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, Color, type Mesh } from "three";

import { LIGHTING } from "@/config/lighting";

import { SKY_FRAGMENT, SKY_VERTEX } from "./skyShader";
import { sunDirection } from "./sunDirection";

const SEGMENTS = { width: 24, height: 12 } as const;
/** Drawn before everything else. */
const RENDER_ORDER = -1;

/** A gradient sky dome that follows the camera, so it is always at the same distance. */
export function Sky() {
  const dome = useRef<Mesh>(null);
  const uniforms = useMemo(() => {
    const { sky } = LIGHTING;
    return {
      uHorizon: { value: new Color(sky.horizon) },
      uMiddle: { value: new Color(sky.middle) },
      uZenith: { value: new Color(sky.zenith) },
      uGlow: { value: new Color(sky.sunGlow) },
      uSunDirection: { value: sunDirection() },
      uGlowPower: { value: sky.sunGlowPower },
      uMiddleHeight: { value: sky.middleHeight },
      uZenithHeight: { value: sky.zenithHeight },
    };
  }, []);

  useFrame(({ camera }) => {
    dome.current?.position.copy(camera.position);
  });

  return (
    <mesh ref={dome} renderOrder={RENDER_ORDER} frustumCulled={false}>
      <sphereGeometry args={[LIGHTING.sky.radius, SEGMENTS.width, SEGMENTS.height]} />
      <shaderMaterial
        vertexShader={SKY_VERTEX}
        fragmentShader={SKY_FRAGMENT}
        uniforms={uniforms}
        side={BackSide}
        depthWrite={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  );
}
