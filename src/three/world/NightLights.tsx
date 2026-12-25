import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  Color,
  Mesh,
  Points,
  ShaderMaterial,
  type BufferGeometry,
  type Group,
} from "three";

import type { GroundBox } from "@/config/districts";

import { DETAIL_FADE } from "@/config/farDetail";
import type { QualityTier } from "@/config/quality";
import { MAX_FRAME_DT_S } from "@/config/scene";
import { SQUARE_DETAIL } from "@/config/squareDetail";
import { NIGHT_LIGHTS } from "@/config/timeOfDay";
import { rampShare } from "@/lib/ramp";

import { referenceEye } from "../camera/referenceEye";
import { useReducedMotion } from "../core/useReducedMotion";
import { detailVisible } from "./detailVisibility";
import {
  FIREFLY_FRAGMENT,
  FIREFLY_VERTEX,
  POOL_FRAGMENT,
  POOL_VERTEX,
  fireflyGeometry,
  fireflyPlacements,
  lanternPoolGeometry,
} from "./nightLightGeometry";
import type { DayState } from "./timeOfDay";

/** Below this share of night the effects are not drawn at all (no draw calls by day). */
const VISIBLE_FROM = 0.01;

export interface NightLightsProps {
  day: DayState;
  tier: QualityTier;
  /** False while a room is shown: the camera is not on the square then, so the effects stay as they were. */
  active?: boolean;
}

/** The ground footprint of a geometry that sits at the world's origin (measured once). */
function groundBoxOf(geometry: BufferGeometry): GroundBox {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox ?? { min: { x: 0, z: 0 }, max: { x: 0, z: 0 } };
  return { minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z };
}

function createResources(tier: QualityTier) {
  const { pool, fireflies } = NIGHT_LIGHTS;
  const additive = { transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false };
  const poolMaterial = new ShaderMaterial({
    name: "lantern-pools",
    vertexShader: POOL_VERTEX,
    fragmentShader: POOL_FRAGMENT,
    uniforms: { uColor: { value: new Color(pool.color) }, uStrength: { value: 0 } },
    ...additive,
  });
  const pools = new Mesh(lanternPoolGeometry(), poolMaterial);
  pools.name = "night:lantern-pools";

  const count = tier === "low" ? fireflies.lowCount : fireflies.count;
  const fireflyMaterial = new ShaderMaterial({
    name: "fireflies",
    vertexShader: FIREFLY_VERTEX,
    fragmentShader: FIREFLY_FRAGMENT,
    uniforms: {
      uColor: { value: new Color(fireflies.color) },
      uStrength: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: fireflies.sizePx * fireflies.sizeDistanceM },
      uMaxSize: { value: fireflies.maxSizePx },
      uDrift: { value: fireflies.driftM },
      uDriftSpeed: { value: fireflies.driftSpeed },
      uBlinkSpeed: { value: fireflies.blinkSpeed },
    },
    ...additive,
  });
  const swarm = new Points(fireflyGeometry(fireflyPlacements(count)), fireflyMaterial);
  swarm.name = "night:fireflies";
  return {
    pools,
    poolMaterial,
    swarm,
    fireflyMaterial,
    poolsBox: groundBoxOf(pools.geometry),
    swarmBox: groundBoxOf(swarm.geometry),
  };
}

type NightResources = ReturnType<typeof createResources>;

/** Whether each effect is near enough to the camera to be drawn (`SQUARE_DETAIL.view`, with hysteresis). */
interface NearState {
  pools: boolean;
  swarm: boolean;
  /** How much of each is there: they fade with the props they belong to (`DETAIL_FADE`). */
  poolsShare: number;
  swarmShare: number;
}

function updateNear(
  resources: NightResources,
  near: NearState,
  x: number,
  z: number,
  deltaS: number,
): void {
  const { beyondM, hysteresisM } = SQUARE_DETAIL.view;
  near.pools = detailVisible(resources.poolsBox, x, z, near.pools, beyondM, hysteresisM);
  near.swarm = detailVisible(resources.swarmBox, x, z, near.swarm, beyondM, hysteresisM);
  near.poolsShare = rampShare(near.poolsShare, near.pools, deltaS, DETAIL_FADE.durationS);
  near.swarmShare = rampShare(near.swarmShare, near.swarm, deltaS, DETAIL_FADE.durationS);
}

/**
 * Fade the effects with the night and move the fireflies (`time` null: they hold still). An effect is
 * drawn only at night and only while the camera is near the square (like the square's props).
 */
function applyNight(
  resources: NightResources,
  near: NearState,
  night: number,
  time: number,
  pixelRatio: number,
) {
  const { pools, poolMaterial, swarm, fireflyMaterial } = resources;
  const dark = night > VISIBLE_FROM;
  pools.visible = dark && near.poolsShare > 0;
  swarm.visible = dark && near.swarmShare > 0;
  if (!dark) return;
  const { pool, fireflies } = NIGHT_LIGHTS;
  const set = (material: ShaderMaterial, name: string, value: number) => {
    const uniform = material.uniforms[name];
    if (uniform) uniform.value = value;
  };
  set(poolMaterial, "uStrength", night * pool.strength * near.poolsShare);
  set(fireflyMaterial, "uStrength", night * near.swarmShare);
  set(fireflyMaterial, "uTime", time);
  set(fireflyMaterial, "uSize", fireflies.sizePx * fireflies.sizeDistanceM * pixelRatio);
  set(fireflyMaterial, "uMaxSize", fireflies.maxSizePx * pixelRatio);
}

/**
 * The night on the square: warm pools of light under the lanterns and fireflies round the plants.
 * Both fade in with the time of day's `night` and are hidden by day (no draw calls). Two draws at
 * night (one merged mesh, one point cloud), no real light. The fireflies hang still under reduced
 * motion.
 */
export function NightLights({ day, tier, active = true }: NightLightsProps) {
  const group = useRef<Group>(null);
  const resources = useMemo(() => createResources(tier), [tier]);
  const time = useRef(0);
  const near = useRef<NearState>({ pools: true, swarm: true, poolsShare: 1, swarmShare: 1 });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const { pools, swarm } = resources;
    const parent = group.current;
    parent?.add(pools, swarm);
    return () => {
      parent?.remove(pools, swarm);
      pools.geometry.dispose();
      resources.poolMaterial.dispose();
      swarm.geometry.dispose();
      resources.fireflyMaterial.dispose();
    };
  }, [resources]);

  useFrame(({ gl }, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    if (!reducedMotion) time.current += dt;
    if (active) {
      const eye = referenceEye();
      updateNear(resources, near.current, eye.x, eye.z, dt);
    }
    applyNight(resources, near.current, day.live.night, time.current, gl.getPixelRatio());
  });

  return <group ref={group} />;
}
