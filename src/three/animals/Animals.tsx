import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  CircleGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Vector3,
  type Bone,
  type Group,
} from "three";

import {
  ANIMAL_BODIES,
  ANIMAL_JOINT_NAMES,
  ANIMAL_RULES,
  ANIMALS,
  ANIMALS_PER_KIND,
  type AnimalSpec,
} from "@/config/animals";
import type { QualityTier } from "@/config/quality";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { PLAZA } from "@/config/world";

import type { PlayerSim } from "../character/playerSim";
import { fitScaleInUse } from "../camera/closeUp";
import { useReducedMotion } from "../core/useReducedMotion";
import { animalMesh, createAnimal, disposeAnimal } from "../builders/animals/createAnimal";
import type { MaterialSet } from "../materials/createMaterialSet";
import { isWalkable } from "../navigation/grid";
import { planRoute } from "../navigation/planner";
import type { GroundPoint } from "../navigation/shapes";
import { getWorldGrid } from "../navigation/worldGrid";
import { squareLifeVisible } from "../world/squareDetail";
import type { SquareLife } from "../life/squareLife";
import { createBrain, stepBrain, type AnimalBrain, type BrainWorld } from "./animalBrain";
import { createPose, easePose, targetPose, type AnimalPose } from "./animalPose";

const QUARTER_TURN = Math.PI / 2;

/** The animals a tier shows: the first ones of each kind in `ANIMALS`. */
export function animalsForTier(tier: QualityTier): AnimalSpec[] {
  const left = { ...ANIMALS_PER_KIND[tier] };
  return ANIMALS.filter((spec) => {
    if (left[spec.kind] <= 0) return false;
    left[spec.kind] -= 1;
    return true;
  });
}

/** One animal on the square: its mesh, its bones (in joint order), its brain and its poses. */
export interface AnimalActor {
  spec: AnimalSpec;
  group: Group;
  bones: Bone[];
  brain: AnimalBrain;
  shown: AnimalPose;
  target: AnimalPose;
}

function createActor(spec: AnimalSpec, materials: MaterialSet): AnimalActor {
  const group = createAnimal(spec, materials);
  const bones = animalMesh(group)?.skeleton.bones ?? [];
  return {
    spec,
    group,
    bones,
    brain: createBrain(spec),
    shown: createPose(),
    target: createPose(),
  };
}

/** The square as the brains see it: the static grid, the plaza disc and the player (moved in place). */
interface SquareWorld extends BrainWorld {
  player: GroundPoint;
}

function squareWorld(): SquareWorld {
  const grid = getWorldGrid();
  const reach = PLAZA.radius - ANIMAL_RULES.plazaInsetM;
  return {
    player: { x: 0, z: 0 },
    route: (from, to) => planRoute(grid, from, to)?.waypoints ?? null,
    canStand: (point) =>
      Math.hypot(point.x - PLAZA.center.x, point.z - PLAZA.center.z) <= reach &&
      isWalkable(grid, point),
  };
}

/** Copy an actor's brain and pose onto its group and bones. */
function applyActor(actor: AnimalActor): void {
  const { group, bones, brain, shown, spec } = actor;
  group.position.set(brain.follower.x, 0, brain.follower.z);
  group.rotation.y = brain.follower.yaw;
  const rest = ANIMAL_BODIES[spec.kind].joints.body;
  ANIMAL_JOINT_NAMES.forEach((name, index) => {
    const bone = bones[index];
    const angles = shown.joints[name];
    bone?.rotation.set(angles.x, angles.y, angles.z);
  });
  bones[0]?.position.setY(rest.y + shown.lift);
}

const shadowMatrix = new Matrix4();
const shadowScale = new Vector3();

/** Where the brains see the player this frame. */
function placePlayer(world: SquareWorld, sim: PlayerSim): void {
  world.player.x = sim.follower.x;
  world.player.z = sim.follower.z;
}

/** Place the blob shadow of each actor under it. */
function applyShadows(shadows: InstancedMesh, actors: readonly AnimalActor[]): void {
  actors.forEach((actor, index) => {
    const { joints } = ANIMAL_BODIES[actor.spec.kind];
    const length = Math.abs(joints.legFL.z - joints.legBL.z) * 2;
    const radius = length * ANIMAL_RULES.shadow.radiusShare;
    shadowMatrix.makeRotationX(-QUARTER_TURN);
    shadowMatrix.scale(shadowScale.set(radius, radius, 1));
    shadowMatrix.setPosition(
      actor.brain.follower.x,
      ANIMAL_RULES.shadow.lift,
      actor.brain.follower.z,
    );
    shadows.setMatrixAt(index, shadowMatrix);
  });
  shadows.instanceMatrix.needsUpdate = true;
}

export interface AnimalsProps {
  materials: MaterialSet;
  /** The square's activities: the animals are registered there (to be clicked and petted). */
  life: SquareLife;
  tier: QualityTier;
  sim: PlayerSim;
  /** The square is on the screen: only then do the animals live (a room pauses them). */
  active: boolean;
}

/**
 * The cats and dogs of the square. Each is one skinned mesh (one draw call); their blob shadows are
 * one instanced mesh. Every frame each brain is stepped (rest, wander, flee, follow), the pose eases
 * towards what the activity asks for, and the bones are set. They are hidden, and their brains not
 * stepped, while the camera is far from the plaza (`SQUARE_DETAIL.life`). Under reduced motion they rest where
 * they are and their poses jump instead of blending. Nothing is allocated per frame.
 */
export function Animals({ materials, tier, sim, life, active }: AnimalsProps) {
  const root = useRef<Group>(null);
  const time = useRef(0);
  /** The camera is near enough to the plaza to see the animals (`SQUARE_DETAIL.life`). */
  const near = useRef(true);
  const reducedMotion = useReducedMotion();
  const world = useMemo(() => squareWorld(), []);
  const actors = useMemo(
    () => animalsForTier(tier).map((spec) => createActor(spec, materials)),
    [tier, materials],
  );
  const shadows = useMemo(() => {
    const geometry = new CircleGeometry(1, ANIMAL_RULES.shadow.segments);
    const material = new MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: ANIMAL_RULES.shadow.opacity,
      depthWrite: false,
    });
    const mesh = new InstancedMesh(geometry, material, Math.max(actors.length, 1));
    mesh.name = "animals:shadows";
    mesh.count = actors.length;
    mesh.frustumCulled = false;
    return mesh;
  }, [actors.length]);

  useEffect(() => {
    for (const actor of actors) life.animals.set(actor.spec.id, actor.brain);
    return () => {
      for (const actor of actors) life.animals.delete(actor.spec.id);
    };
  }, [actors, life]);

  useEffect(() => {
    const parent = root.current;
    for (const actor of actors) parent?.add(actor.group);
    return () => {
      for (const actor of actors) {
        parent?.remove(actor.group);
        disposeAnimal(actor.group, materials);
      }
    };
  }, [actors, materials]);

  useEffect(() => {
    const parent = root.current;
    parent?.add(shadows);
    return () => {
      parent?.remove(shadows);
      shadows.geometry.dispose();
      shadows.material.dispose();
      shadows.dispose();
    };
  }, [shadows]);

  useFrame(({ camera, size }, delta) => {
    if (!active) return;
    const fitScale = fitScaleInUse(size.width / size.height);
    near.current = squareLifeVisible(camera.position.x, camera.position.z, near.current, fitScale);
    if (root.current) root.current.visible = near.current;
    // Hidden from the far districts: not drawn and not stepped (their brains rest until the camera is back).
    if (!near.current) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    time.current += dt;
    placePlayer(world, sim);
    const rate = reducedMotion ? Infinity : ANIMAL_RULES.poseRatePerS;
    for (const actor of actors) {
      stepBrain(actor.brain, dt, world, reducedMotion);
      const { brain } = actor;
      targetPose(
        {
          kind: brain.kind,
          activity: brain.activity,
          speed: brain.follower.speed,
          walked: brain.walked,
          time: reducedMotion ? 0 : time.current,
          wagging: brain.kind === "dog" && (brain.activity === "follow" || brain.held),
        },
        actor.target,
      );
      easePose(actor.shown, actor.target, rate, dt);
      applyActor(actor);
    }
    applyShadows(shadows, actors);
  }, FRAME_PRIORITY.ambient);

  return <group ref={root} name="animals" />;
}
