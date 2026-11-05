import { useAnimations } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useRef } from "react";
import { Float32BufferAttribute, type AnimationClip, type CircleGeometry, type Group } from "three";

import { CHARACTER } from "@/config/character";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { FULL_TURN, degToRad } from "@/lib/geometry";

import { useReducedMotion } from "../core/useReducedMotion";
import { nextAnimation, walkTimeScale, type CharacterAnimation } from "./animationState";
import { createCrossfadeState, crossfadeTo } from "./crossfade";
import type { PlayerSim } from "./playerSim";

/** The placeholder has no clips; a model brings its own (stage 8). One shared empty list. */
const NO_CLIPS: AnimationClip[] = [];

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
  /** Animation clips of the character model (empty for the capsule). */
  clips?: AnimationClip[];
}

/**
 * What the character looks like: a capsule with a nose, a soft ground shadow and, when a model
 * supplies clips named in `CHARACTER.animation.clips`, an idle/walk crossfade driven by the ground
 * speed. In stage 8 the capsule is replaced by the GLTF scene (as `root`'s child) and its
 * `animations` are passed as `clips`; nothing else here changes.
 */
export function CharacterBody({ sim, clips = NO_CLIPS }: CharacterBodyProps) {
  const { body, animation, placeholder, shadow, decal } = CHARACTER;
  const reducedMotion = useReducedMotion();
  const root = useRef<Group>(null);
  const placeholderRef = useRef<Group>(null);
  const { actions } = useAnimations(clips, root);
  // Created once per clip set, not per frame.
  const lookup = useCallback(
    (name: CharacterAnimation) => actions[animation.clips[name]],
    [actions, animation.clips],
  );
  const fade = useRef(createCrossfadeState());
  const state = useRef<CharacterAnimation>("idle");
  const bobPhase = useRef(0);
  // A new clip set (a model arrived) starts from scratch: the first frame plays the right clip.
  useEffect(() => {
    fade.current = createCrossfadeState();
  }, [actions]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    const { speed } = sim.follower;

    const next = nextAnimation(state.current, speed, animation);
    if (next !== state.current || fade.current.current === null) {
      state.current = next;
      crossfadeTo(fade.current, lookup, next, reducedMotion ? 0 : animation.crossfadeS);
    }
    const walk = lookup("walk");
    if (walk) walk.timeScale = walkTimeScale(speed, animation.referenceWalkSpeedMps);

    // The capsule has no legs: bob and lean a little so a walk reads (not under reduced motion).
    const model = placeholderRef.current;
    if (!model) return;
    if (reducedMotion) {
      model.position.y = 0;
      model.rotation.x = 0;
      return;
    }
    const pace = Math.min(speed / CHARACTER.motion.maxSpeedMps, 1);
    bobPhase.current =
      (bobPhase.current + (speed * dt * FULL_TURN) / placeholder.bobStrideM) % FULL_TURN;
    model.position.y = Math.abs(Math.sin(bobPhase.current)) * placeholder.bobAmplitudeM * pace;
    model.rotation.x = degToRad(placeholder.leanDeg) * pace;
  }, FRAME_PRIORITY.body);

  return (
    <group>
      <group ref={root}>
        <group ref={placeholderRef}>
          <mesh position={[0, body.heightM / 2, 0]} receiveShadow>
            <capsuleGeometry
              args={[
                body.radiusM,
                body.heightM - body.radiusM * 2,
                body.segments.cap,
                body.segments.radial,
              ]}
            />
            <meshStandardMaterial color={body.color} />
          </mesh>
          <mesh position={[0, body.nose.heightM, body.nose.forwardM]}>
            <sphereGeometry
              args={[body.nose.radiusM, body.segments.radial, body.segments.radial]}
            />
            <meshStandardMaterial color={body.nose.color} />
          </mesh>
        </group>
      </group>
      <mesh position={[0, shadow.y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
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
