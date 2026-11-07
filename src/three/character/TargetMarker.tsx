import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh, MeshBasicMaterial } from "three";

import { CHARACTER } from "@/config/character";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";

import { useReducedMotion } from "../core/useReducedMotion";
import type { PlayerSim } from "./playerSim";

/**
 * The ring that appears where the visitor clicked (at the snapped target, so a click on a house
 * shows where the character really goes), grows a little and fades out. It is animated through refs
 * in the frame loop, restarted when `sim.moveVersion` changes; no React state. Under reduced
 * motion the ring does not grow, it only fades.
 */
export function TargetMarker({ sim }: { sim: PlayerSim }) {
  const { marker, decal } = CHARACTER;
  const reducedMotion = useReducedMotion();
  const mesh = useRef<Mesh>(null);
  const material = useRef<MeshBasicMaterial>(null);
  // Starts at the current version: a marker that mounts later does not replay an old click.
  const seen = useRef(sim.moveVersion);
  const age = useRef(Infinity);

  useFrame((_, delta) => {
    const node = mesh.current;
    const paint = material.current;
    if (!node || !paint) return;

    if (sim.moveVersion !== seen.current) {
      seen.current = sim.moveVersion;
      age.current = 0;
      node.position.set(sim.target.x, marker.y, sim.target.z);
    }
    if (age.current >= marker.durationS) {
      node.visible = false;
      return;
    }

    age.current += Math.min(delta, MAX_FRAME_DT_S);
    const progress = Math.min(age.current / marker.durationS, 1);
    const eased = 1 - (1 - progress) * (1 - progress);
    node.visible = progress < 1;
    node.scale.setScalar(reducedMotion ? 1 : 1 + (marker.endScale - 1) * eased);
    paint.opacity = marker.startOpacity * (1 - progress);
  }, FRAME_PRIORITY.body);

  return (
    <mesh
      ref={mesh}
      visible={false}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={marker.renderOrder}
    >
      <ringGeometry args={[marker.innerRadiusM, marker.outerRadiusM, marker.segments]} />
      <meshBasicMaterial
        ref={material}
        color={marker.color}
        transparent
        opacity={marker.startOpacity}
        depthWrite={false}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={decal.polygonOffset}
        polygonOffsetUnits={decal.polygonOffset}
      />
    </mesh>
  );
}
