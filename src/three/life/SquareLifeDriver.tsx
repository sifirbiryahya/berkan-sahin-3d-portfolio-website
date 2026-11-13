import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeGeometry,
  Vector3,
  type Camera,
  type Group,
  type Object3D,
} from "three";

import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { LIFE_PROBE_HEIGHT_M, PETTING } from "@/config/squareLife";

import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { getProbe, type SceneProbe } from "../core/probe";
import type { DistrictState } from "../world/districtState";
import { stepActivity, type SquareLife } from "./squareLife";

const HALF = 0.5;

function heartGeometry(): ShapeGeometry {
  const { start, curves, curveSegments } = PETTING.heart.outline;
  const shape = new Shape();
  shape.moveTo(start.x, start.y);
  for (const [ax, ay, bx, by, x, y] of curves) shape.bezierCurveTo(ax, ay, bx, by, x, y);
  const geometry = new ShapeGeometry(shape, curveSegments);
  // Centred on its middle, sized to the configured height.
  geometry.translate(-HALF, -HALF, 0);
  geometry.scale(PETTING.heart.sizeM, PETTING.heart.sizeM, 1);
  return geometry;
}

/**
 * Show the heart over the petted animal: rising and fading, always facing the camera. Under
 * reduced motion it stays where it appears and only fades.
 */
function placeHeart(
  heart: Mesh,
  material: MeshBasicMaterial,
  life: SquareLife,
  camera: Object3D,
  reducedMotion: boolean,
) {
  const shown = life.heart;
  const brain = shown ? life.animals.get(shown.animalId) : undefined;
  if (!shown || !brain) {
    heart.visible = false;
    return;
  }
  const t = Math.min(shown.ageS / PETTING.heart.seconds, 1);
  heart.visible = true;
  heart.position.set(
    brain.follower.x,
    PETTING.heart.liftM + (reducedMotion ? 0 : PETTING.heart.riseM * t),
    brain.follower.z,
  );
  heart.quaternion.copy(camera.quaternion);
  material.opacity = 1 - t * t;
}

const probePoint = new Vector3();
const PROBE_HEIGHT = LIFE_PROBE_HEIGHT_M;

/** Where a world point is on the canvas (CSS pixels), for the end-to-end tests. */
function screenOf(
  x: number,
  y: number,
  z: number,
  camera: Camera,
  size: { width: number; height: number },
  out: { x: number; y: number; visible: boolean },
): void {
  probePoint.set(x, y, z).project(camera);
  out.visible = probePoint.z < 1 && Math.abs(probePoint.x) <= 1 && Math.abs(probePoint.y) <= 1;
  out.x = ((probePoint.x + 1) / 2) * size.width;
  out.y = ((1 - probePoint.y) / 2) * size.height;
}

/** Publish the activity and the click points of the first swing seat and the first animal. */
function publishLife(
  probe: SceneProbe,
  sim: PlayerSim,
  life: SquareLife,
  camera: Camera,
  size: { width: number; height: number },
): void {
  const { activity } = sim;
  probe.life.activity = activity.kind;
  probe.life.seat = activity.kind === "seated" ? activity.seatId : null;
  probe.life.animal =
    activity.kind === "petting"
      ? activity.animalId
      : activity.kind === "heading" && activity.target.kind === "animal"
        ? activity.target.animalId
        : null;
  const swing = life.seats.find((seat) => seat.swing !== null);
  if (swing) {
    screenOf(
      swing.ground.x,
      PROBE_HEIGHT.swing,
      swing.ground.z,
      camera,
      size,
      probe.life.swingScreen,
    );
  }
  const [animal] = life.animals.values();
  const screen = probe.life.animalScreen;
  screen.id = animal?.id ?? null;
  if (animal) {
    screenOf(animal.follower.x, PROBE_HEIGHT.animal, animal.follower.z, camera, size, screen);
  } else {
    screen.visible = false;
  }
}

function markOccupied(life: SquareLife, seatId: string): void {
  const pivot = life.pivots.get(seatId);
  if (pivot) pivot.userData.occupied = true;
}

/**
 * Finds the pivot of every swing seat in the world (the swings stand in the park, which is built
 * after the square, so a seat may have none yet: it cannot be ridden until it has).
 */
function resolvePivots(life: SquareLife, world: Group, sim: PlayerSim): void {
  life.pivots.clear();
  for (const seat of life.seats) {
    if (!seat.swing) continue;
    const pivot = world.getObjectByName(seat.swing.pivotName);
    if (pivot) life.pivots.set(seat.id, pivot);
  }
  // A rebuilt world (a tier change) while the character rides: the new seat is still taken.
  const { activity } = sim;
  if (activity.kind === "seated") markOccupied(life, activity.seatId);
}

export interface SquareLifeDriverProps {
  life: SquareLife;
  sim: PlayerSim;
  /** The built world: the swing seats' pivots are found in it. */
  world: Group;
  /** The districts built so far: the swings stand in the park, built after the square. */
  districts: DistrictState;
  /** The square is on the screen (a room pauses it). */
  active: boolean;
}

/**
 * Runs the small pleasures of the square: every frame it steps the character's activity (arriving,
 * sitting, swinging, petting; `squareLife.ts`) before the character is moved, so a seated body
 * follows its swing in the same frame. It also draws the heart over a petted animal.
 */
export function SquareLifeDriver({ life, sim, world, districts, active }: SquareLifeDriverProps) {
  const reducedMotion = useReducedMotion();
  const heart = useMemo(() => {
    const material = new MeshBasicMaterial({
      color: PETTING.heart.color,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new Mesh(heartGeometry(), material);
    mesh.name = "life:heart";
    mesh.visible = false;
    return { mesh, material };
  }, []);
  const root = useRef<Group>(null);
  const seenRevision = useRef(-1);

  useEffect(() => {
    seenRevision.current = -1;
    return () => life.pivots.clear();
  }, [life, world, sim]);

  useEffect(() => {
    const parent = root.current;
    parent?.add(heart.mesh);
    return () => {
      parent?.remove(heart.mesh);
      heart.mesh.geometry.dispose();
      heart.material.dispose();
    };
  }, [heart]);

  useFrame(({ camera, size }, delta) => {
    // A district was built or torn down (or the world rebuilt): find the swings' pivots again.
    if (seenRevision.current !== districts.revision) {
      seenRevision.current = districts.revision;
      resolvePivots(life, world, sim);
    }
    if (!active) return;
    stepActivity(sim, life, Math.min(delta, MAX_FRAME_DT_S), reducedMotion);
    placeHeart(heart.mesh, heart.material, life, camera, reducedMotion);
    publishLife(getProbe(), sim, life, camera, size);
  }, FRAME_PRIORITY.life);

  return <group ref={root} name="life" />;
}
