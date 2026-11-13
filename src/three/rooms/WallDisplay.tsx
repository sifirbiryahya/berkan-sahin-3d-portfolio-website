import { useMemo } from "react";
import type { Texture } from "three";

import type { ProjectionScreen as ScreenSpec } from "@/config/interiorRooms";
import { ROOM_DISPLAY } from "@/config/roomScreen";
import { ROOM_SHELL } from "@/config/rooms";
import { degToRad } from "@/lib/geometry";

import { wallPoint, wallU, wallYawDeg } from "../builders/roomLayout";

const HALF = 2;
const BOTH_SIDES = 2;

export interface WallDisplayProps {
  screen: ScreenSpec;
  /** What the display shows: drawn by its owner, shown here. */
  texture: Texture;
}

/**
 * A large flat display hung on the wall (docs/adr/0018): a thin black frame standing off the
 * plaster and the picture on its face. The picture is unlit (a screen gives its own light), dimmed
 * a little so a bright page does not glow like a lamp; it is opaque and still, unlike a projection.
 */
export function WallDisplay({ screen, texture }: WallDisplayProps) {
  const { bezelM, depthM, faceOutM, frame, brightness } = ROOM_DISPLAY;
  const place = useMemo(() => {
    const u = wallU(ROOM_SHELL, screen.wall, screen.at);
    return {
      frame: wallPoint(ROOM_SHELL, screen.wall, u, screen.y, depthM / HALF),
      face: wallPoint(ROOM_SHELL, screen.wall, u, screen.y, depthM + faceOutM),
      yaw: degToRad(wallYawDeg(screen.wall)),
    };
  }, [screen, depthM, faceOutM]);

  return (
    <group>
      <mesh
        position={[place.frame.x, place.frame.y, place.frame.z]}
        rotation={[0, place.yaw, 0]}
        castShadow={false}
        receiveShadow
      >
        <boxGeometry
          args={[screen.width + bezelM * BOTH_SIDES, screen.height + bezelM * BOTH_SIDES, depthM]}
        />
        <meshStandardMaterial
          color={frame.color}
          roughness={frame.roughness}
          metalness={frame.metalness}
        />
      </mesh>
      <mesh position={[place.face.x, place.face.y, place.face.z]} rotation={[0, place.yaw, 0]}>
        <planeGeometry args={[screen.width, screen.height]} />
        <meshBasicMaterial
          map={texture}
          color={[brightness, brightness, brightness]}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
