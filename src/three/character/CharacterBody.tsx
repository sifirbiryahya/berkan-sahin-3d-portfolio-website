import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Float32BufferAttribute, type CircleGeometry } from "three";

import { CHARACTER } from "@/config/character";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";

import { createAdventurer, disposeAdventurer } from "../builders/createAdventurer";
import { useReducedMotion } from "../core/useReducedMotion";
import type { MaterialSet } from "../materials/createMaterialSet";
import { nextAnimation, type CharacterAnimation } from "./animationState";
import { createCrossfadeState, stepCrossfade } from "./crossfade";
import { gestureProgress } from "./gesture";
import type { PlayerSim } from "./playerSim";
import { advanceWalkPhase, createPose, createPoseParams, poseAt } from "./pose";
import { applyPose, findRig } from "./rig";

const COMPONENTS_RGBA = 4;
const OPAQUE = 1;

/**
 * Soft round shadow without a texture: a disc whose vertex colours are black with alpha 1 in the
 * centre and 0 on the rim. (The directional shadow map is static, so it cannot follow the walker.)
 */
function applyBlobAlpha(geometry: CircleGeometry | null): void {
  if (geometry === null) return;
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * COMPONENTS_RGBA);
  // CircleGeometry writes the centre vertex first, then the rim.
  colors[COMPONENTS_RGBA - 1] = OPAQUE;
  geometry.setAttribute("color", new Float32BufferAttribute(colors, COMPONENTS_RGBA));
}

export interface CharacterBodyProps {
  sim: PlayerSim;
  /** The shared material set: the adventurer uses its `flat` material (not disposed here). */
  materials: MaterialSet;
  /** How much larger than the model it is drawn (`CHARACTER.scale` on the square, less in a room). */
  scale?: number;
}

/**
 * What the character looks like: the procedural adventurer (one skinned mesh) with a soft ground
 * shadow. Each frame the pose (`pose.ts`: idle or walk mixed by the ground speed, plus a gesture)
 * is written to the bones; nothing is allocated and no React state changes. The walk cycle
 * advances with the distance walked, so the feet do not slide. The component owns the adventurer's
 * geometry and skeleton (freed on unmount); the material belongs to the shared set.
 */
export function CharacterBody({ sim, materials, scale = CHARACTER.scale }: CharacterBodyProps) {
  const { animation, shadow, decal } = CHARACTER;
  const reducedMotion = useReducedMotion();
  const adventurer = useMemo(() => createAdventurer(materials), [materials]);
  const rig = useMemo(() => findRig(adventurer), [adventurer]);
  // Freed when the scene goes away (a StrictMode remount re-uploads what it needs: dispose is safe).
  useEffect(() => () => disposeAdventurer(adventurer, materials), [adventurer, materials]);

  const fade = useRef(createCrossfadeState());
  const state = useRef<CharacterAnimation>("idle");
  const params = useRef(createPoseParams());
  const pose = useRef(createPose());
  const time = useRef(0);

  useFrame((_, delta) => {
    // Out of sight (inside a house during the door transition): nothing to pose.
    if (sim.hidden) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const { speed } = sim.follower;
    const input = params.current;

    state.current = nextAnimation(state.current, speed, animation);
    time.current += dt;
    input.walkBlend = stepCrossfade(
      fade.current,
      state.current,
      dt,
      reducedMotion ? 0 : animation.crossfadeS,
    );
    // The walk runs in model space: a larger character covers the same ground with a longer stride.
    input.walkPhase = advanceWalkPhase(input.walkPhase, (speed * dt) / scale, speed / scale);
    input.speedMps = speed / scale;
    input.timeS = time.current;
    input.gesture = sim.gesture.kind;
    input.gestureProgress = gestureProgress(sim.gesture, performance.now());
    input.reducedMotion = reducedMotion;

    applyPose(rig, poseAt(input, pose.current));
  }, FRAME_PRIORITY.body);

  return (
    <group scale={scale}>
      <primitive object={adventurer} dispose={null} />
      <mesh
        position={[0, shadow.y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={shadow.renderOrder}
      >
        <circleGeometry ref={applyBlobAlpha} args={[shadow.radiusM, shadow.segments]} />
        <meshBasicMaterial
          color={shadow.color}
          vertexColors
          transparent
          opacity={shadow.opacity}
          depthWrite={false}
          toneMapped={false}
          polygonOffset
          polygonOffsetFactor={decal.polygonOffset}
          polygonOffsetUnits={decal.polygonOffset}
        />
      </mesh>
    </group>
  );
}
