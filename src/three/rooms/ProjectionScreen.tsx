import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type MeshBasicMaterial,
  type Texture,
} from "three";

import type { ProjectionScreen as ScreenSpec } from "@/config/interiorRooms";
import type { QualityTier } from "@/config/quality";
import { ROOM_SCREEN } from "@/config/roomScreen";
import { ROOM_SHELL } from "@/config/rooms";
import { degToRad, FULL_TURN, type Vec3 } from "@/lib/geometry";
import type { DocumentProjection } from "@/lib/projection";

import { wallFrame, wallPoint, wallU, wallYawDeg } from "../builders/roomLayout";
import { useReducedMotion } from "../core/useReducedMotion";
import { documentAspect } from "./screenLayout";
import { useScreenTexture } from "./useScreenTexture";

const VERTEX_SIZE = 3;
const PICTURE_ORDER = 1;
const BEAM_ORDER = 2;

/** The four corners of the picture on its wall, counter-clockwise seen from inside the room. */
export function screenCorners(screen: ScreenSpec, out: number): Vec3[] {
  const frame = wallFrame(ROOM_SHELL, screen.wall);
  const centre = wallPoint(
    ROOM_SHELL,
    screen.wall,
    wallU(ROOM_SHELL, screen.wall, screen.at),
    screen.y,
    out,
  );
  const corner = (side: number, up: number): Vec3 => ({
    x: centre.x + (frame.uDir.x * side * screen.width) / 2,
    y: centre.y + (up * screen.height) / 2,
    z: centre.z + (frame.uDir.z * side * screen.width) / 2,
  });
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
}

/** The four sides of the cone of light from the lens to the picture's corners. */
function beamGeometry(lens: Vec3, corners: readonly Vec3[]): BufferGeometry {
  const positions: number[] = [];
  corners.forEach((corner, index) => {
    const next = corners[(index + 1) % corners.length] ?? corner;
    positions.push(lens.x, lens.y, lens.z, corner.x, corner.y, corner.z, next.x, next.y, next.z);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, VERTEX_SIZE));
  return geometry;
}

export interface ProjectedPictureProps {
  screen: ScreenSpec;
  /** What is projected: drawn by its owner, shown here. */
  texture: Texture;
  /** Where the projector's lens is, in the room; null leaves the beam out. */
  lens: Vec3 | null;
}

/**
 * A picture a room's projector throws on the wall (docs/adr/0014) and the beam that throws it.
 * The picture is an unlit plane just in front of the bare plaster: it shows its texture at full
 * brightness whatever the room's light, like a projected image, and its edges fade into the wall.
 * It breathes a little; under reduced motion it is still. The beam is a faint cone, drawn
 * additively and without depth writes, so it never hides anything.
 */
export function ProjectedPicture({ screen, texture, lens }: ProjectedPictureProps) {
  const reducedMotion = useReducedMotion();
  const material = useRef<MeshBasicMaterial>(null);
  const centre = useMemo(
    () =>
      wallPoint(
        ROOM_SHELL,
        screen.wall,
        wallU(ROOM_SHELL, screen.wall, screen.at),
        screen.y,
        ROOM_SCREEN.surfaceOutM,
      ),
    [screen],
  );
  const beam = useMemo(
    () =>
      lens === null ? null : beamGeometry(lens, screenCorners(screen, ROOM_SCREEN.surfaceOutM)),
    [lens, screen],
  );
  // The beam's geometry is made here, so it is freed here.
  useEffect(() => () => beam?.dispose(), [beam]);

  useFrame(({ clock }) => {
    const paint = material.current;
    if (paint === null) return;
    const { low, periodS } = ROOM_SCREEN.pulse;
    const wave = (1 + Math.sin((clock.elapsedTime / periodS) * FULL_TURN)) / 2;
    paint.color.setScalar(reducedMotion ? 1 : low + (1 - low) * wave);
  });

  return (
    <>
      {/* Fixed order between the two transparent meshes: the beam always lights over the picture. */}
      <mesh
        renderOrder={PICTURE_ORDER}
        position={[centre.x, centre.y, centre.z]}
        rotation={[0, degToRad(wallYawDeg(screen.wall)), 0]}
      >
        <planeGeometry args={[screen.width, screen.height]} />
        {/* Transparent for the faded edges; nothing stands between it and the wall behind. */}
        <meshBasicMaterial
          ref={material}
          map={texture}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {beam !== null ? (
        // R3F disposes the beam's material on unmount (`dispose={null}` would skip it and keep its
        // program alive); a second dispose of the geometry, also freed below, is harmless.
        <mesh geometry={beam} renderOrder={BEAM_ORDER}>
          <meshBasicMaterial
            color={ROOM_SCREEN.beam.color}
            transparent
            opacity={ROOM_SCREEN.beam.opacity}
            blending={AdditiveBlending}
            depthWrite={false}
            side={DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ) : null}
    </>
  );
}

export interface ProjectionScreenProps {
  screen: ScreenSpec;
  projection: DocumentProjection;
  tier: QualityTier;
  lens: Vec3 | null;
}

/** A document on the wall (the CV, the About page, the Contact page): laid out to fit it whole. */
export function ProjectionScreen({ screen, projection, tier, lens }: ProjectionScreenProps) {
  const texture = useScreenTexture(projection, tier, documentAspect(screen));
  return <ProjectedPicture screen={screen} texture={texture} lens={lens} />;
}
