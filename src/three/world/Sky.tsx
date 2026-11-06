import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, Color, type Mesh } from "three";

import { LIGHTING } from "@/config/lighting";
import { degToRad } from "@/lib/geometry";

import { SKY_FRAGMENT, SKY_VERTEX } from "./skyShader";
import { skySunDirection } from "./sunDirection";

const SEGMENTS = { width: 24, height: 12 } as const;
/** Drawn before everything else. */
const RENDER_ORDER = -1;

/** A gradient sky dome with the sun that follows the camera, so it is always at the same distance. */
export function Sky() {
  const dome = useRef<Mesh>(null);
  const uniforms = useMemo(() => {
    const { sky } = LIGHTING;
    const { sun } = sky;
    return {
      uHorizon: { value: new Color(sky.horizon) },
      uMiddle: { value: new Color(sky.middle) },
      uZenith: { value: new Color(sky.zenith) },
      uSunDirection: { value: skySunDirection() },
      uSunColor: { value: new Color(sun.color) },
      uSunSize: { value: Math.cos(degToRad(sun.discSizeDeg)) },
      uSunEdge: { value: Math.cos(degToRad(sun.discSizeDeg + sun.discFeatherDeg)) },
      uHaloColor: { value: new Color(sun.haloColor) },
      uHaloPower: { value: sun.haloPower },
      uHaloStrength: { value: sun.haloStrength },
      uGlowColor: { value: new Color(sun.glowColor) },
      uGlowPower: { value: sun.glowPower },
      uGlowStrength: { value: sun.glowStrength },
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
