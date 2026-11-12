import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, Color, Mesh, Points, ShaderMaterial, type Group } from "three";

import type { QualityTier } from "@/config/quality";
import { MAX_FRAME_DT_S } from "@/config/scene";
import { NIGHT_LIGHTS } from "@/config/timeOfDay";

import { useReducedMotion } from "../core/useReducedMotion";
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
  return { pools, poolMaterial, swarm, fireflyMaterial };
}

type NightResources = ReturnType<typeof createResources>;

/** Fade the effects with the night and move the fireflies (`time` null: they hold still). */
function applyNight(resources: NightResources, night: number, time: number, pixelRatio: number) {
  const { pools, poolMaterial, swarm, fireflyMaterial } = resources;
  const visible = night > VISIBLE_FROM;
  pools.visible = visible;
  swarm.visible = visible;
  if (!visible) return;
  const { pool, fireflies } = NIGHT_LIGHTS;
  const set = (material: ShaderMaterial, name: string, value: number) => {
    const uniform = material.uniforms[name];
    if (uniform) uniform.value = value;
  };
  set(poolMaterial, "uStrength", night * pool.strength);
  set(fireflyMaterial, "uStrength", night);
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
export function NightLights({ day, tier }: NightLightsProps) {
  const group = useRef<Group>(null);
  const resources = useMemo(() => createResources(tier), [tier]);
  const time = useRef(0);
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
    if (!reducedMotion) time.current += Math.min(delta, MAX_FRAME_DT_S);
    applyNight(resources, day.live.night, time.current, gl.getPixelRatio());
  });

  return <group ref={group} />;
}
