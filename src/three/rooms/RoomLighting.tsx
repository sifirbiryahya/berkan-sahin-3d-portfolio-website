import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { DirectionalLight } from "three";

import { ROOM_LIGHT } from "@/config/interiorRooms";
import { QUALITY, type QualityTier } from "@/config/quality";
import type { RoomPreset } from "@/config/rooms";
import { FRAME_PRIORITY } from "@/config/scene";
import type { Vec3 } from "@/lib/geometry";

import { roomSun } from "../builders/roomLayout";

export interface RoomLightingProps {
  preset: RoomPreset;
  tier: QualityTier;
  /** Where the room's lanterns and candles are, the ones to light first. */
  lamps: readonly Vec3[];
}

/**
 * The light of a walkable room: the preset's sky light and the sun through its window, plus a few
 * of its lamps as point lights without shadows (none on the low tier). The sun's shadow is drawn
 * once, like the square's: the furniture does not move, and the character has its own blob.
 *
 * As in `world/Lighting`, a light that has just been mounted has no shadow map yet, and drawing
 * with it before its first shadow render makes the GPU driver complain: a callback that runs before
 * the render asks for the update while the map is missing.
 */
export function RoomLighting({ preset, tier, lamps }: RoomLightingProps) {
  const { hemisphere, sun, lamp } = preset.lighting;
  const { shadow } = ROOM_LIGHT;
  const castShadow = QUALITY[tier].shadowMapSize > 0;
  const light = useRef<DirectionalLight>(null);
  useFrame(({ gl }) => {
    const current = light.current;
    if (current?.castShadow && current.shadow.map === null) gl.shadowMap.needsUpdate = true;
  }, FRAME_PRIORITY.shadowGuard);

  // The light looks at the middle of the room (its default target) from the sun's side.
  const position = useMemo((): [number, number, number] => {
    const direction = roomSun(preset)?.toward ?? { x: 0, y: 1, z: 0 };
    return [
      direction.x * shadow.distance,
      direction.y * shadow.distance,
      direction.z * shadow.distance,
    ];
  }, [preset, shadow.distance]);
  const lit = lamps.slice(0, ROOM_LIGHT.lamps[tier]);

  return (
    <>
      <hemisphereLight
        args={[hemisphere.sky, hemisphere.ground, hemisphere.intensity * ROOM_LIGHT.hemisphereGain]}
      />
      <directionalLight
        // Shadows on or off is a different light (a tier change).
        key={castShadow ? "shadow" : "plain"}
        ref={light}
        color={sun.color}
        intensity={sun.intensity * ROOM_LIGHT.sunGain}
        position={position}
        castShadow={castShadow}
        shadow-mapSize={[shadow.mapSize, shadow.mapSize]}
        shadow-camera-left={-shadow.span}
        shadow-camera-right={shadow.span}
        shadow-camera-top={shadow.span}
        shadow-camera-bottom={-shadow.span}
        shadow-camera-near={1}
        shadow-camera-far={shadow.depth}
        shadow-bias={shadow.bias}
        shadow-normalBias={shadow.normalBias}
      />
      {lit.map((at, index) => (
        <pointLight
          key={index}
          color={lamp.color}
          intensity={ROOM_LIGHT.lamp.intensity}
          distance={ROOM_LIGHT.lamp.distance}
          decay={ROOM_LIGHT.lamp.decay}
          position={[at.x, at.y, at.z]}
        />
      ))}
    </>
  );
}
