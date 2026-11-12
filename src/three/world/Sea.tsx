import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  Color,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type ShaderMaterial,
} from "three";

import { LIGHTING, SEA_VARIANT_BY_TIER } from "@/config/lighting";
import type { QualityTier } from "@/config/quality";
import { MAX_FRAME_DT_S } from "@/config/scene";
import { FOAM_SPOTS } from "@/config/scenery";
import { MOON } from "@/config/timeOfDay";
import { COAST_X, SEA_LEVEL } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { useReducedMotion } from "../core/useReducedMotion";
import { SEA_VERTEX, seaFragment } from "./seaShader";
import { skyDirection, skySunDirection } from "./sunDirection";
import type { DayState, LivePalette } from "./timeOfDay";

const TWO_PI = Math.PI * 2;
const QUARTER_TURN = Math.PI / 2;

export interface SeaProps {
  /** The tier in force: the low tier draws the cheaper shader (`SEA_VARIANT_BY_TIER`). */
  tier: QualityTier;
  /** The time of day: the water's colours and what glints on it (the sun, or the moon at night). */
  day: DayState;
}

const MOON_DIRECTION = skyDirection(MOON.azimuthDeg, MOON.elevationDeg);
const moonGlint = new Color(MOON.color);
const scratch = new Color();

function copyColor(uniforms: Record<string, IUniform>, name: string, color: Color): void {
  const uniform = uniforms[name];
  if (uniform?.value instanceof Color) uniform.value.copy(color);
}

/**
 * Copy the time of day into the sea: its palette, the foam, and the glint. By day the drawn sun
 * glints; once the sun is weaker than the moon the moon does (a softer, cooler glint).
 */
function applyDay(uniforms: Record<string, IUniform>, live: LivePalette): void {
  copyColor(uniforms, "uDeep", live.seaDeep);
  copyColor(uniforms, "uShallow", live.seaShallow);
  copyColor(uniforms, "uSky", live.seaReflect);
  copyColor(uniforms, "uHorizonColor", live.seaHorizon);
  copyColor(uniforms, "uFoamColor", live.seaFoam);
  const direction = uniforms.uSunDirection?.value;
  if (!(direction instanceof Vector3)) return;
  if (live.skySunStrength >= live.moon) {
    skySunDirection(direction, live.skySunElevationDeg);
    copyColor(
      uniforms,
      "uSunColor",
      scratch.copy(live.skySunColor).multiplyScalar(live.skySunStrength),
    );
  } else {
    direction.copy(MOON_DIRECTION);
    copyColor(
      uniforms,
      "uSunColor",
      scratch.copy(moonGlint).multiplyScalar(live.moon * MOON.seaGlint),
    );
  }
}

/**
 * The sea: one big plane with a small shader. Its clock is our own accumulated time (R3F resets
 * its clock whenever the frameloop switches, which would make the waves jump) and stands still
 * under reduced motion. Each shader variant has its own material (the `key`: R3F creates the new
 * one and disposes the old one), and the uniforms are shared, so the waves do not jump when the
 * variant changes.
 */
export function Sea({ tier, day }: SeaProps) {
  const variant = SEA_VARIANT_BY_TIER[tier];
  const fragmentShader = useMemo(() => seaFragment(variant), [variant]);
  const material = useRef<ShaderMaterial>(null);
  const time = useRef(0);
  const reducedMotion = useReducedMotion();

  const uniforms = useMemo(() => {
    const { sea } = LIGHTING;
    const { foam } = sea;
    return UniformsUtils.merge([
      UniformsLib.fog,
      {
        uTime: { value: 0 },
        uDeep: { value: new Color(sea.deep) },
        uShallow: { value: new Color(sea.shallow) },
        uSky: { value: new Color(sea.reflect) },
        uHorizonColor: { value: new Color(sea.horizon.color) },
        uHorizon: {
          value: new Vector3(sea.horizon.start, sea.horizon.end, sea.horizon.strength),
        },
        uSunDirection: { value: skySunDirection() },
        uSunColor: { value: new Color(LIGHTING.sky.sun.color) },
        uWaves: {
          value: sea.waves.map((wave) => {
            const heading = degToRad(wave.headingDeg);
            return new Vector4(
              Math.cos(heading),
              Math.sin(heading),
              TWO_PI / wave.wavelength,
              wave.slope,
            );
          }),
        },
        uCoastX: { value: COAST_X },
        uShallowRange: { value: sea.shallowRange },
        uFresnelPower: { value: sea.fresnelPower },
        uFresnelBase: { value: sea.fresnelBase },
        uGlintPower: { value: sea.glintPower },
        uGlintStrength: { value: sea.glintStrength },
        uWaveFade: { value: sea.waveFade },
        uFoamColor: { value: new Color(foam.color) },
        uShore: {
          value: new Vector4(
            foam.shore.width,
            foam.shore.solid,
            foam.shore.speed,
            foam.shore.scale,
          ),
        },
        uShoreMix: { value: new Vector2(foam.shore.breakup, foam.shore.strength) },
        uCrest: {
          value: new Vector4(
            foam.crest.threshold,
            foam.crest.soft,
            foam.crest.scale,
            foam.crest.breakup,
          ),
        },
        uCrestStrength: { value: foam.crest.strength },
        uHeightScale: { value: 1 / sea.waves.reduce((sum, wave) => sum + wave.slope, 0) },
        uFoamFade: { value: new Vector3(foam.fade.near, foam.fade.far, foam.fade.goneFactor) },
        uShoreNoise: {
          value: new Vector4(
            foam.shore.noise.breakupDrift,
            foam.shore.noise.laceDrift,
            foam.shore.noise.laceScale,
            foam.shore.noise.washPhase,
          ),
        },
        uShoreWash: {
          value: new Vector4(
            foam.shore.wash.spatialPhase,
            foam.shore.wash.minReach,
            foam.shore.wash.laceTear,
            foam.shore.noQuayDistance,
          ),
        },
        uCrestNoise: {
          value: new Vector4(
            foam.crest.drift.x,
            foam.crest.drift.z,
            foam.crest.grain.scale,
            foam.crest.grain.drift,
          ),
        },
        uCrestGrainFloor: { value: foam.crest.grain.floor },
        uSpots: {
          value: FOAM_SPOTS.map((spot) => new Vector4(spot.x, spot.z, spot.radius, spot.reach)),
        },
      },
    ]);
  }, []);

  useFrame((_, delta) => {
    const shader = material.current;
    if (shader) applyDay(shader.uniforms, day.live);
    if (reducedMotion) return;
    time.current += Math.min(delta, MAX_FRAME_DT_S) * LIGHTING.sea.waveSpeed;
    const uniform = shader?.uniforms.uTime;
    if (uniform) uniform.value = time.current;
  });

  return (
    <mesh position={[0, SEA_LEVEL, 0]} rotation={[-QUARTER_TURN, 0, 0]}>
      <planeGeometry args={[LIGHTING.sea.extent, LIGHTING.sea.extent]} />
      <shaderMaterial
        key={variant}
        ref={material}
        vertexShader={SEA_VERTEX}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        fog
      />
    </mesh>
  );
}
