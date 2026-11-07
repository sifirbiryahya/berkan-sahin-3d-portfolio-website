import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh, MeshBasicMaterial } from "three";

import { CHARACTER } from "@/config/character";
import { INTERACTION } from "@/config/interaction";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { useNavigationStore, type QueuedRequest } from "@/store/navigation";

import { useReducedMotion } from "../core/useReducedMotion";
import { queuedMarkerOpacity } from "./markerPulse";

/**
 * The dim ring on the ground where the visitor clicked while the exit sequence was still running
 * (docs/adr/0010): the walk there starts as soon as the exit ends, and this tells them it was
 * heard. It reads the machine's `queued` request imperatively in the frame loop (no React state),
 * breathes slowly and is still under reduced motion. It goes away when the walk starts (the normal
 * target marker takes over at the snapped point) or the request is dropped.
 */
export function QueuedMarker() {
  const { marker, decal } = CHARACTER;
  const reducedMotion = useReducedMotion();
  const mesh = useRef<Mesh>(null);
  const material = useRef<MeshBasicMaterial>(null);
  // The request the ring is placed for: a new one moves the ring and restarts the breathing.
  const placedFor = useRef<QueuedRequest | null>(null);
  const elapsed = useRef(0);

  useFrame((_, delta) => {
    const node = mesh.current;
    const paint = material.current;
    if (!node || !paint) return;

    const { queued } = useNavigationStore.getState();
    if (queued === null || queued.kind !== "ground") {
      placedFor.current = null;
      node.visible = false;
      return;
    }
    if (placedFor.current !== queued) {
      placedFor.current = queued;
      elapsed.current = 0;
      node.position.set(queued.x, marker.y, queued.z);
    }
    node.visible = true;
    elapsed.current += Math.min(delta, MAX_FRAME_DT_S);
    paint.opacity = queuedMarkerOpacity(elapsed.current, reducedMotion);
  }, FRAME_PRIORITY.body);

  return (
    <mesh
      ref={mesh}
      visible={false}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={INTERACTION.queuedMarker.renderOrder}
    >
      <ringGeometry args={[marker.innerRadiusM, marker.outerRadiusM, marker.segments]} />
      <meshBasicMaterial
        ref={material}
        color={marker.color}
        transparent
        opacity={INTERACTION.queuedMarker.opacity}
        depthWrite={false}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={decal.polygonOffset}
        polygonOffsetUnits={decal.polygonOffset}
      />
    </mesh>
  );
}
