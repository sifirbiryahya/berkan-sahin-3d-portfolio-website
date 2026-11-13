import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { DirectionalLight, HemisphereLight } from "three";

import { ENVIRONMENT, LIGHTING } from "@/config/lighting";
import { QUALITY, type QualityTier } from "@/config/quality";
import { FRAME_PRIORITY } from "@/config/scene";

import type { PlayerSim } from "../character/playerSim";
import { shadowFrameOf, shadowRegionAt, type ShadowRegion } from "./shadowFrame";
import { sunDirection } from "./sunDirection";
import type { DayState, LivePalette } from "./timeOfDay";

export interface LightingProps {
  tier: QualityTier;
  /** The time of day: the colour and strength of both lights (their direction never changes). */
  day: DayState;
  /** The player: the static shadow is drawn over the region it stands in (docs/adr/0019). */
  sim: PlayerSim;
}

const SUN = sunDirection();

/**
 * Centres the sun's shadow frustum on a region: the light keeps its direction, its position and its
 * target move with the region's centre, and the frustum takes the region's size.
 */
function frameShadow(light: DirectionalLight, region: ShadowRegion): void {
  const { center, extent } = shadowFrameOf(region);
  const { lightDistance } = LIGHTING.shadow;
  light.position.set(
    center.x + SUN.x * lightDistance,
    SUN.y * lightDistance,
    center.z + SUN.z * lightDistance,
  );
  light.target.position.set(center.x, 0, center.z);
  // The target is not part of the scene graph: its matrix is not updated by the renderer.
  light.target.updateMatrixWorld();
  const camera = light.shadow.camera;
  camera.left = -extent;
  camera.right = extent;
  camera.top = extent;
  camera.bottom = -extent;
  camera.updateProjectionMatrix();
}

/** Copy the time of day into the two lights. */
function applyDay(
  sun: DirectionalLight | null,
  fill: HemisphereLight | null,
  live: LivePalette,
): void {
  if (sun) {
    sun.color.copy(live.sunColor);
    sun.intensity = live.sunIntensity;
  }
  if (fill) {
    fill.color.copy(live.hemiSky);
    fill.groundColor.copy(live.hemiGround);
    // The environment light does much of what the fill did (docs/adr/0017).
    fill.intensity = live.hemiIntensity * ENVIRONMENT.hemisphereScale;
  }
}

/**
 * Exactly two lights: the warm low sun (with a static shadow over the plaza when the quality tier
 * has shadows) and a hemisphere fill. The time of day sets their colours and strengths every frame;
 * the sun keeps its direction, so the static shadow stays right all day (at night it is the moon).
 * The shadow is static (`autoUpdate` is off on the canvas; ReadySignal and the context-restore
 * handler ask for the update). Its frustum covers the region the player is in, the square or one
 * district, and is drawn once more when the player walks into another (docs/adr/0019).
 *
 * A light that has just been mounted (a tier change gives it a new map size, hence a new light) has
 * no shadow map yet. Drawing a frame before its first shadow render binds an empty colour texture
 * to the depth-compare sampler of every lit material, which a real GPU driver reports as
 * "GL_INVALID_OPERATION: Mismatch between texture format and sampler type" for each draw. A
 * passive effect cannot prevent that (a frame can run between the commit and the effect), so a
 * callback that runs before the render asks for the update while the map is missing.
 */
export function Lighting({ tier, day, sim }: LightingProps) {
  const { sun, hemisphere, shadow } = LIGHTING;
  const mapSize = QUALITY[tier].shadowMapSize;
  const light = useRef<DirectionalLight>(null);
  const fill = useRef<HemisphereLight>(null);
  const region = useRef<ShadowRegion>("plaza");
  /** The light the current region was framed for (a tier change mounts a new one). */
  const framed = useRef<DirectionalLight | null>(null);
  useFrame(({ gl }) => {
    const current = light.current;
    if (current) {
      const next = shadowRegionAt(sim.follower, region.current);
      if (next !== region.current || framed.current !== current) {
        region.current = next;
        framed.current = current;
        frameShadow(current, next);
        gl.shadowMap.needsUpdate = true;
      }
    }
    if (current?.castShadow && current.shadow.map === null) gl.shadowMap.needsUpdate = true;
    applyDay(current, fill.current, day.live);
  }, FRAME_PRIORITY.shadowGuard);

  return (
    <>
      <directionalLight
        // A new map size needs a new light.
        key={mapSize}
        ref={light}
        color={sun.color}
        intensity={sun.intensity}
        castShadow={mapSize > 0}
        shadow-mapSize={[mapSize, mapSize]}
        shadow-camera-near={shadow.near}
        shadow-camera-far={shadow.far}
        shadow-bias={shadow.bias}
        shadow-normalBias={shadow.normalBias}
        shadow-radius={shadow.radius}
      />
      <hemisphereLight
        ref={fill}
        args={[
          hemisphere.skyColor,
          hemisphere.groundColor,
          hemisphere.intensity * ENVIRONMENT.hemisphereScale,
        ]}
      />
    </>
  );
}
