import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeGeometry,
  Vector3,
  type Camera,
  type Group,
  type Object3D,
} from "three";

import { BALLOON_COUNT } from "@/config/lunapark/balloonRules";
import { stallPoint } from "@/config/lunapark/balloonStall";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { LIFE_PROBE_HEIGHT_M, PETTING } from "@/config/squareLife";
import { ALL_USABLES } from "@/config/usables";

import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { getProbe, type SceneProbe } from "../core/probe";
import { balloonMiddle } from "../games/balloonWall";
import type { DistrictState } from "../world/districtState";
import { publishActivityState } from "./activityStatus";
import { vehicleOf } from "./driving";
import { rideAngle, rideSeatMatrix } from "../rides/rideRuntime";
import { isDocked } from "../vehicles/vehicleRuntime";
import { holdStationParts } from "./exercise/parts";
import { stationOf, stepActivity, targetPoint, type SquareLife } from "./squareLife";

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

/** Reused for every usable in every frame. */
const usablePoint = { x: 0, z: 0 };

/**
 * Publish the activity and the click points of the first swing seat, of every usable of the park,
 * the gym and the pier (seats, apparatus, stations and the boat) and of the first animal.
 */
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
  probe.life.apparatus = activity.kind === "using" ? activity.apparatusId : null;
  probe.life.station = activity.kind === "exercising" ? activity.stationId : null;
  probe.life.reps = activity.kind === "exercising" ? activity.rep.count : 0;
  probe.life.posture =
    activity.kind === "seated" ||
    activity.kind === "using" ||
    activity.kind === "exercising" ||
    activity.kind === "driving" ||
    activity.kind === "riding"
      ? activity.posture
      : "stand";
  const { vehicle } = probe.life;
  const id = activity.kind === "driving" ? activity.vehicleId : "boat";
  const driven = vehicleOf(life, id);
  const { state } = driven;
  vehicle.id = id;
  vehicle.x = state.x;
  vehicle.z = state.z;
  vehicle.yaw = state.yaw;
  vehicle.speed = state.speed;
  vehicle.phase = activity.kind === "driving" ? activity.phase : "none";
  vehicle.docked = isDocked(driven);
  publishBumperCars(probe, life);
  if (activity.kind === "playing") publishBalloons(probe, life, camera, size);
  publishRide(probe, sim, life);
  probe.life.animal =
    activity.kind === "petting"
      ? activity.animalId
      : activity.kind === "heading" && activity.target.kind === "animal"
        ? activity.target.animalId
        : null;
  for (const usable of ALL_USABLES) {
    const point = targetPoint(life, usable.target, usablePoint);
    if (!point) continue;
    const screen = (probe.life.usableScreen[usable.id] ??= { x: 0, y: 0, visible: false });
    screenOf(point.x, usable.probeHeightM, point.z, camera, size, screen);
  }
  const swing = life.seats.find((seat) => seat.kind === "swing");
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

/** Where the bumper cars are (for the tests). */
function publishBumperCars(probe: SceneProbe, life: SquareLife): void {
  const { bumper } = probe.life;
  bumper.bumps = life.arena.bumps;
  let index = 0;
  for (const { state } of life.arena.cars) {
    const car = (bumper.cars[index] ??= { x: 0, z: 0 });
    car.x = state.x;
    car.z = state.z;
    index += 1;
  }
}

const balloonAt = { x: 0, y: 0, z: 0 };

/** Where the balloons of the balloon game are on the canvas (for the tests). */
function publishBalloons(
  probe: SceneProbe,
  life: SquareLife,
  camera: Camera,
  size: { width: number; height: number },
): void {
  for (let index = 0; index < BALLOON_COUNT; index += 1) {
    const { x, y, z } = balloonMiddle(index, life.balloons, balloonAt);
    stallPoint(x, y, z, balloonAt);
    const screen = (probe.life.balloonScreen[index] ??= { x: 0, y: 0, visible: false });
    screenOf(balloonAt.x, balloonAt.y, balloonAt.z, camera, size, screen);
  }
}

const rideSeat = new Matrix4();

/** The ride the character rides: which, how far it is along, the ride's turn and the seat's height (for the tests). */
function publishRide(probe: SceneProbe, sim: PlayerSim, life: SquareLife): void {
  const { activity } = sim;
  const { ride } = probe.life;
  if (activity.kind !== "riding") {
    ride.id = "none";
    ride.slot = -1;
    ride.phase = "none";
    ride.angle = 0;
    ride.seatY = 0;
    return;
  }
  const runtime = life.rides[activity.rideId];
  ride.id = activity.rideId;
  ride.slot = activity.slot;
  ride.phase = activity.phase;
  ride.angle = rideAngle(runtime);
  ride.seatY =
    activity.slot < 0 ? 0 : (rideSeatMatrix(runtime, activity.slot, rideSeat).elements[13] ?? 0);
}

function markOccupied(life: SquareLife, id: string): void {
  const pivot = life.pivots.get(id);
  if (pivot) pivot.userData.occupied = true;
}

/**
 * Finds the pivot of every swing seat and of the seesaw, and of every moving part of the gym's
 * stations (by the part's name), in the world (they stand in the park and the gym, built after the
 * square, so a seat may have none yet: it is then a plain seat, not carried).
 */
function resolvePivots(life: SquareLife, world: Group, sim: PlayerSim): void {
  life.pivots.clear();
  for (const seat of life.seats) {
    if (!seat.ride) continue;
    const pivot = world.getObjectByName(seat.ride.pivotName);
    if (pivot) life.pivots.set(seat.id, pivot);
  }
  for (const station of life.stations) {
    for (const part of station.moving) {
      const pivot = world.getObjectByName(part.name);
      if (pivot) life.pivots.set(part.name, pivot);
    }
  }
  // A rebuilt world (a tier change) while the character rides or lifts: the new pivot is still taken.
  const { activity } = sim;
  if (activity.kind === "seated") markOccupied(life, activity.seatId);
  if (activity.kind === "exercising") {
    const station = stationOf(life, activity.stationId);
    if (station) holdStationParts(station, life.pivots, true);
  }
}

export interface SquareLifeDriverProps {
  life: SquareLife;
  sim: PlayerSim;
  /** The built world: the swing seats' and the barbell's pivots are found in it. */
  world: Group;
  /** The districts built so far: the swings stand in the park and the barbell in the gym, built after the square. */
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
    publishActivityState(sim, life);
    publishLife(getProbe(), sim, life, camera, size);
  }, FRAME_PRIORITY.life);

  return <group ref={root} name="life" />;
}
