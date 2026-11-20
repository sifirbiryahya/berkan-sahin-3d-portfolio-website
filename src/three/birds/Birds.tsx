import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Group,
  type IUniform,
} from "three";

import { GULL_SHAPE, GULLS, PIGEON_SHAPE, PIGEONS, type BirdShape } from "@/config/birds";
import type { QualityTier } from "@/config/quality";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";

import type { PlayerSim } from "../character/playerSim";
import { fitScaleInUse } from "../camera/closeUp";
import { useReducedMotion } from "../core/useReducedMotion";
import { birdGeometry } from "../builders/birds/birdGeometry";
import { squareLifeVisible } from "../world/squareDetail";
import type { DayState } from "../world/timeOfDay";
import {
  createBirdPose,
  createPigeons,
  gullFlights,
  gullPose,
  pigeonPose,
  stepPigeon,
  type BirdPose,
  type GullFlight,
  type Pigeon,
} from "./birdMotion";
import type { GroundPoint } from "../navigation/shapes";

/** Phases of the flock spread by the golden angle (no two birds beat in step). */
const GOLDEN_ANGLE = 2.399;
/** Folded wings of a bird on the ground (share of the span left out). */
const FOLDED = 0.12;
/** Below this share of night the gulls fly; after dark they are gone. */
const GULLS_UNTIL_NIGHT = 0.6;

/**
 * A bird material: flat-shaded vertex colours whose wings (everything further out than half the
 * body) beat in the vertex shader. Per instance: `aFlap` (how hard the wings beat, 0..1), `aSpread`
 * (1 spread, small folded) and `aPhase` (so the flock does not beat in step).
 */
function birdMaterial(shape: BirdShape, flapRate: number, time: IUniform<number>) {
  const material = new MeshStandardMaterial({
    name: "bird",
    vertexColors: true,
    flatShading: true,
    roughness: 0.9,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uFlapRate = { value: flapRate };
    shader.uniforms.uHalfBody = { value: shape.body.width / 2 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aFlap;
        attribute float aSpread;
        attribute float aPhase;
        uniform float uTime;
        uniform float uFlapRate;
        uniform float uHalfBody;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float out_ = abs(transformed.x) - uHalfBody;
        if (out_ > 0.0) {
          transformed.x = sign(transformed.x) * (uHalfBody + out_ * aSpread);
          transformed.y += sin(uTime * uFlapRate + aPhase) * out_ * aSpread * aFlap;
        }`,
      );
  };
  return material;
}

/** One flock: an instanced mesh with its per-instance wing attributes. */
function createFlock(name: string, shape: BirdShape, count: number, flapRate: number) {
  const time: IUniform<number> = { value: 0 };
  const geometry: BufferGeometry = birdGeometry(shape);
  const flap = new InstancedBufferAttribute(new Float32Array(count), 1);
  const spread = new InstancedBufferAttribute(new Float32Array(count).fill(1), 1);
  const phase = new InstancedBufferAttribute(
    Float32Array.from({ length: count }, (_, i) => i * GOLDEN_ANGLE),
    1,
  );
  geometry.setAttribute("aFlap", flap);
  geometry.setAttribute("aSpread", spread);
  geometry.setAttribute("aPhase", phase);
  const mesh = new InstancedMesh(geometry, birdMaterial(shape, flapRate, time), count);
  mesh.name = name;
  mesh.frustumCulled = false;
  return { mesh, time, flap, spread };
}

type Flock = ReturnType<typeof createFlock>;

const matrix = new Matrix4();
const rotation = new Quaternion();
const euler = new Euler(0, 0, 0, "YXZ");
const place = new Vector3();
const UNIT = new Vector3(1, 1, 1);

/** Write a pose into instance `index` of a flock. */
function setBird(flock: Flock, index: number, pose: BirdPose, spread: number): void {
  euler.set(pose.pitch, pose.yaw, pose.roll);
  rotation.setFromEuler(euler);
  matrix.compose(place.set(pose.x, pose.y, pose.z), rotation, UNIT);
  flock.mesh.setMatrixAt(index, matrix);
  flock.flap.setX(index, pose.flap);
  flock.spread.setX(index, spread);
}

function finish(flock: Flock): void {
  flock.mesh.instanceMatrix.needsUpdate = true;
  flock.flap.needsUpdate = true;
  flock.spread.needsUpdate = true;
}

function disposeFlock(flock: Flock): void {
  flock.mesh.geometry.dispose();
  flock.mesh.material.dispose();
  flock.mesh.dispose();
}

interface BirdFlocks {
  gulls: Flock;
  pigeons: Flock;
  flights: GullFlight[];
  pigeonStates: Pigeon[];
  pose: BirdPose;
  player: GroundPoint;
}

/** Move every bird for this frame and write the instances. */
function stepBirds(
  flocks: BirdFlocks,
  dt: number,
  time: number,
  sim: PlayerSim,
  reducedMotion: boolean,
  night: number,
  pigeonsNear: boolean,
): void {
  const { gulls, pigeons, flights, pigeonStates, pose, player } = flocks;
  gulls.time.value = time;
  pigeons.time.value = time;

  gulls.mesh.visible = !reducedMotion && night < GULLS_UNTIL_NIGHT;
  flights.forEach((flight, index) => setBird(gulls, index, gullPose(flight, time, pose), 1));
  finish(gulls);

  // Far from the plaza the pigeons are neither drawn nor stepped.
  pigeons.mesh.visible = pigeonsNear;
  if (!pigeonsNear) return;
  player.x = sim.follower.x;
  player.z = sim.follower.z;
  pigeonStates.forEach((pigeon, index) => {
    stepPigeon(pigeon, dt, player, reducedMotion);
    pigeonPose(pigeon, time, reducedMotion, pose);
    setBird(pigeons, index, pose, pigeon.mode === "flying" ? 1 : FOLDED);
  });
  finish(pigeons);
}

export interface BirdsProps {
  tier: QualityTier;
  sim: PlayerSim;
  day: DayState;
  /** The square is on the screen (a room pauses the birds). */
  active: boolean;
}

/**
 * Gulls circling over the harbour and pigeons round the fountain: two instanced meshes, two draw
 * calls. The gulls glide (and are gone after dark); a pigeon flies off when the character comes
 * close and lands further round. Under reduced motion the gulls are not shown and the pigeons stay
 * on the ground, still.
 */
export function Birds({ tier, sim, day, active }: BirdsProps) {
  const root = useRef<Group>(null);
  const time = useRef(0);
  /** The camera is near enough to the plaza to see the pigeons (`SQUARE_DETAIL.life`). */
  const pigeonsNear = useRef(true);
  const reducedMotion = useReducedMotion();
  const flocks = useMemo((): BirdFlocks => {
    const gullCount = GULLS.count[tier];
    const pigeonCount = PIGEONS.count[tier];
    return {
      gulls: createFlock("birds:gulls", GULL_SHAPE, gullCount, GULLS.flapRate),
      pigeons: createFlock("birds:pigeons", PIGEON_SHAPE, pigeonCount, PIGEONS.flapRate),
      flights: gullFlights(gullCount),
      pigeonStates: createPigeons(pigeonCount),
      pose: createBirdPose(),
      player: { x: 0, z: 0 },
    };
  }, [tier]);

  useEffect(() => {
    const parent = root.current;
    const { gulls, pigeons } = flocks;
    parent?.add(gulls.mesh, pigeons.mesh);
    return () => {
      parent?.remove(gulls.mesh, pigeons.mesh);
      disposeFlock(gulls);
      disposeFlock(pigeons);
    };
  }, [flocks]);

  useFrame(({ camera, size }, delta) => {
    if (!active) return;
    pigeonsNear.current = squareLifeVisible(
      camera.position.x,
      camera.position.z,
      pigeonsNear.current,
      fitScaleInUse(size.width / size.height),
    );
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    if (!reducedMotion) time.current += dt;
    stepBirds(flocks, dt, time.current, sim, reducedMotion, day.live.night, pigeonsNear.current);
  }, FRAME_PRIORITY.ambient);

  return <group ref={root} name="birds" />;
}
