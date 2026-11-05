import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  type Group,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";

import { INTERACTION } from "@/config/interaction";
import { HOUSES, mapHouses } from "@/config/routes";
import { FRAME_PRIORITY } from "@/config/scene";
import { WORLD_HOUSES } from "@/config/world";
import { degToRad, pointAhead } from "@/lib/geometry";

import type { DoorOpenings } from "./DoorController";

const { doorLight: LIGHT } = INTERACTION;
const GRADIENT_SIZE = 64;
const HALF = 1 / 2;
const QUARTER_TURN = Math.PI / 2;

/** The light of one door (a three.js material owned by this component, changed every frame). */
function setOpacity(material: MeshBasicMaterial, opacity: number): void {
  material.opacity = opacity;
}

/** A soft-edged glow: white in the middle, fading to nothing, tinted by the material colour. */
function createGlowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = GRADIENT_SIZE;
  canvas.height = GRADIENT_SIZE;
  const context = canvas.getContext("2d");
  if (context) {
    const centre = GRADIENT_SIZE * HALF;
    const gradient = context.createRadialGradient(centre, centre, 0, centre, centre, centre);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, GRADIENT_SIZE, GRADIENT_SIZE);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * The warm light that spills out of an open door onto the cobbles in front of it: one flat,
 * additive, soft-edged quad per house whose opacity follows the door's opening. Four small
 * transparent draws at most, and only while a door is open.
 */
export function DoorLight({ openings }: { openings: DoorOpenings }) {
  const group = useRef<Group>(null);
  const resources = useMemo(() => {
    const geometry = new PlaneGeometry(LIGHT.width, LIGHT.length);
    geometry.rotateX(-QUARTER_TURN);
    const texture = createGlowTexture();
    const materials = mapHouses(
      () =>
        new MeshBasicMaterial({
          map: texture,
          color: new Color(LIGHT.color),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: AdditiveBlending,
          fog: false,
        }),
    );
    return { geometry, texture, materials };
  }, []);

  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.texture.dispose();
      for (const material of Object.values(resources.materials)) material.dispose();
    },
    [resources],
  );

  useFrame(() => {
    for (let index = 0; index < HOUSES.length; index += 1) {
      const house = HOUSES[index];
      if (house === undefined) continue;
      const opening = openings[house.id];
      const mesh = group.current?.children[index];
      if (mesh === undefined) continue;
      // A shut door casts no light: the quad is not drawn at all (and nothing else is touched).
      const lit = opening > 0;
      if (lit !== mesh.visible) mesh.visible = lit;
      if (lit) setOpacity(resources.materials[house.id], LIGHT.maxOpacity * opening);
    }
  }, FRAME_PRIORITY.body);

  return (
    <group ref={group}>
      {HOUSES.map((house) => {
        const { doorPoint, yawDeg } = WORLD_HOUSES[house.id];
        const centre = pointAhead(doorPoint, yawDeg, LIGHT.startOffset + LIGHT.length * HALF);
        return (
          <mesh
            key={house.id}
            geometry={resources.geometry}
            material={resources.materials[house.id]}
            position={[centre.x, LIGHT.lift, centre.z]}
            rotation={[0, degToRad(yawDeg), 0]}
            renderOrder={1}
            visible={false}
            frustumCulled={false}
          />
        );
      })}
    </group>
  );
}
