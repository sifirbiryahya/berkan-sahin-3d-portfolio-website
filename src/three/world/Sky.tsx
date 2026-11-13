import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, Color, Vector3, type IUniform, type Mesh, type ShaderMaterial } from "three";

import { LIGHTING } from "@/config/lighting";
import { MOON, STARS } from "@/config/timeOfDay";
import { degToRad } from "@/lib/geometry";

import { SKY_FRAGMENT, SKY_VERTEX } from "./skyShader";
import { skyDirection, skySunDirection } from "./sunDirection";
import type { DayState, LivePalette } from "./timeOfDay";

const SEGMENTS = { width: 24, height: 12 } as const;
/** Drawn before everything else. */
const RENDER_ORDER = -1;

/** The uniforms of the sky material (built once per dome; the environment has its own copy). */
export function createSkyUniforms() {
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
    uSunStrength: { value: 1 },
    uHaloColor: { value: new Color(sun.haloColor) },
    uHaloPower: { value: sun.haloPower },
    uHaloStrength: { value: sun.haloStrength },
    uGlowColor: { value: new Color(sun.glowColor) },
    uGlowPower: { value: sun.glowPower },
    uGlowStrength: { value: sun.glowStrength },
    uMiddleHeight: { value: sky.middleHeight },
    uZenithHeight: { value: sky.zenithHeight },
    uMoonDirection: { value: skyDirection(MOON.azimuthDeg, MOON.elevationDeg, new Vector3()) },
    uMoonColor: { value: new Color(MOON.color) },
    uMoonSize: { value: Math.cos(degToRad(MOON.discSizeDeg)) },
    uMoonEdge: { value: Math.cos(degToRad(MOON.discSizeDeg + MOON.discFeatherDeg)) },
    uMoonHaloColor: { value: new Color(MOON.haloColor) },
    uMoonHaloPower: { value: MOON.haloPower },
    uMoonHaloStrength: { value: MOON.haloStrength },
    uMoonStrength: { value: 0 },
    uStars: { value: 0 },
    uStarField: { value: new Vector3(STARS.density, STARS.threshold, STARS.size) },
    uStarFade: { value: new Vector3(STARS.fadeFrom, STARS.fadeTo, STARS.brightness) },
  };
}

function copyColor(uniforms: Record<string, IUniform>, name: string, color: Color): void {
  const uniform = uniforms[name];
  if (uniform?.value instanceof Color) uniform.value.copy(color);
}

function setNumber(uniforms: Record<string, IUniform>, name: string, value: number): void {
  const uniform = uniforms[name];
  if (uniform) uniform.value = value;
}

/**
 * Copy the time of day into the sky material's own uniforms. (Not into the object handed to the
 * material: R3F keeps its own uniform wrappers, so a number written to the original never arrives;
 * only shared colour objects would.)
 */
export function applySkyDay(uniforms: Record<string, IUniform>, live: LivePalette): void {
  copyColor(uniforms, "uHorizon", live.skyHorizon);
  copyColor(uniforms, "uMiddle", live.skyMiddle);
  copyColor(uniforms, "uZenith", live.skyZenith);
  const direction = uniforms.uSunDirection?.value;
  if (direction instanceof Vector3) skySunDirection(direction, live.skySunElevationDeg);
  copyColor(uniforms, "uSunColor", live.skySunColor);
  copyColor(uniforms, "uHaloColor", live.skyHaloColor);
  copyColor(uniforms, "uGlowColor", live.skyGlowColor);
  setNumber(uniforms, "uSunStrength", live.skySunStrength);
  setNumber(uniforms, "uMoonStrength", live.moon);
  setNumber(uniforms, "uStars", live.stars);
}

export interface SkyProps {
  /** The time of day: colours, the height of the sun, the moon and the stars. */
  day: DayState;
}

/**
 * A gradient sky dome with the sun, and at night the moon and the stars. It follows the camera, so
 * it is always at the same distance. The uniforms are copied from the time of day every frame
 * (a handful of colours, nothing allocated).
 */
export function Sky({ day }: SkyProps) {
  const dome = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => createSkyUniforms(), []);

  useFrame(({ camera }) => {
    dome.current?.position.copy(camera.position);
    const shader = material.current;
    if (shader) applySkyDay(shader.uniforms, day.live);
  });

  return (
    <mesh ref={dome} renderOrder={RENDER_ORDER} frustumCulled={false}>
      <sphereGeometry args={[LIGHTING.sky.radius, SEGMENTS.width, SEGMENTS.height]} />
      <shaderMaterial
        ref={material}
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
