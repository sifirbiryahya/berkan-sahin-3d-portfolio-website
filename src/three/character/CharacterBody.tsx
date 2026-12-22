import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Float32BufferAttribute, type CircleGeometry, type Mesh } from "three";

import { CHARACTER } from "@/config/character";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";

import { createAdventurer, disposeAdventurer } from "../builders/createAdventurer";
import { useReducedMotion } from "../core/useReducedMotion";
import { exercisePose } from "../life/exercise/body";
import type { MaterialSet } from "../materials/createMaterialSet";
import { nextAnimation, type CharacterAnimation } from "./animationState";
import { createCrossfadeState, stepCrossfade } from "./crossfade";
import { gestureProgress } from "./gesture";
import type { PlayerSim } from "./playerSim";
import { advanceWalkPhase, createPose, createPoseParams, poseAt, type Posture } from "./pose";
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

/** The posture the character's activity asks for (an apparatus' route says it for each stretch). */
export function postureOf(sim: PlayerSim): Posture {
  const { activity } = sim;
  if (activity.kind === "petting") return "crouch";
  if (
    activity.kind === "seated" ||
    activity.kind === "using" ||
    activity.kind === "exercising" ||
    activity.kind === "driving" ||
    activity.kind === "riding"
  ) {
    return activity.posture;
  }
  return "stand";
}

/** On its feet although a mount moves it: walking up to a station of the gym, or exercising standing. */
function standsOnGround({ activity }: PlayerSim): boolean {
  return (
    activity.kind === "exercising" &&
    (activity.stage.kind === "walk" || activity.getting.station.root.family === "standing")
  );
}

/** Below this the posture counts as left. */
const POSTURE_DONE = 1e-3;

/** Ease a posture blend towards 0 or 1 (exponential smoothing; an infinite rate jumps). */
function easePosture(current: number, goal: number, ratePerS: number, dt: number): number {
  const k = Number.isFinite(ratePerS) ? 1 - Math.exp(-ratePerS * dt) : 1;
  const next = current + (goal - current) * k;
  return Math.abs(next - goal) < POSTURE_DONE ? goal : next;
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
  const blob = useRef<Mesh>(null);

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
    const posture = postureOf(sim);
    // The repetition is kept once the exercise ends, so the arms and the torso fade out of where they
    // were with the posture instead of snapping to the start of a repetition (reset below).
    if (sim.activity.kind === "exercising") {
      input.exerciseRep = sim.activity.amount;
      input.exerciseCycle = sim.activity.cycle;
    }
    // Folded legs float only while a mount holds the body; standing up, the feet go to the ground.
    input.mounted = sim.mount !== null;
    const blendRate = reducedMotion ? Infinity : CHARACTER.pose.postures.blendPerS;
    if (posture !== "stand" && posture !== input.posture) {
      // Straight from one posture into another (the ladder to the bars): cross-fade, no jump.
      if (input.posture !== "stand" && input.postureBlend > 0) {
        input.fromPosture = input.posture;
        input.postureCrossfade = 0;
      }
      input.posture = posture;
    }
    if (input.fromPosture !== "stand") {
      input.postureCrossfade = easePosture(input.postureCrossfade, 1, blendRate, dt);
      if (input.postureCrossfade === 1) input.fromPosture = "stand";
    }
    input.postureBlend = easePosture(
      input.postureBlend,
      posture === "stand" ? 0 : 1,
      blendRate,
      dt,
    );
    // Back on its feet: the posture is only dropped once the body has come out of it.
    if (posture === "stand" && input.postureBlend === 0) {
      input.posture = "stand";
      input.fromPosture = "stand";
      input.exerciseRep = 0;
    }

    if (sim.activity.kind === "exercising") {
      // On a gym station the pose goes by the exercise's own stages, not by the free cross-fades.
      const { activity } = sim;
      applyPose(rig, exercisePose(activity.getting.station, activity, input, pose.current));
      input.postureBlend = activity.stage.kind === "repeat" ? 1 : 0;
    } else {
      applyPose(rig, poseAt(input, pose.current));
    }
    // Seated, the body is lifted and (on a swing) carried: its ground disc would float and tilt.
    if (blob.current) blob.current.visible = sim.mount === null || standsOnGround(sim);
  }, FRAME_PRIORITY.body);

  return (
    <group scale={scale}>
      <primitive object={adventurer} dispose={null} />
      <mesh
        ref={blob}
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
