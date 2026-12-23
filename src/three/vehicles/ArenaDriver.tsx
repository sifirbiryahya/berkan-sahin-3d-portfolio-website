import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { InstancedMesh, Matrix4, Quaternion, Vector3, type Object3D } from "three";

import { BUMPER_COLORS, type BumperColor } from "@/config/lunapark/bumper";
import { bumperMeshName } from "@/config/lunapark/names";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";

import type { PlayerSim } from "../character/playerSim";
import { useReducedMotion } from "../core/useReducedMotion";
import { vehicleModeOf } from "../life/driving";
import type { SquareLife } from "../life/squareLife";
import type { DistrictState } from "../world/districtState";
import { stepArena, type ArenaCar } from "./arena/bumperArena";

export interface ArenaDriverProps {
  life: SquareLife;
  sim: PlayerSim;
  /** The districts built so far: the arena stands in the fun fair, built after the square. */
  districts: DistrictState;
  /** The square is on the screen (a room pauses it). */
  active: boolean;
}

type CarMeshes = Partial<Record<BumperColor, InstancedMesh>>;

/** The cars' meshes in the fun fair, one for each colour (none while it is not built). */
function findMeshes(group: Object3D | undefined): CarMeshes {
  const meshes: CarMeshes = {};
  for (const color of BUMPER_COLORS) {
    const mesh = group?.getObjectByName(bumperMeshName(color));
    if (mesh instanceof InstancedMesh) meshes[color] = mesh;
  }
  return meshes;
}

const matrix = new Matrix4();
const place = new Vector3();
const turn = new Quaternion();
const UNIT = new Vector3(1, 1, 1);
const Y_AXIS = new Vector3(0, 1, 0);

/** Where a car was last drawn, so one that stands still is not sent to the graphics card again. */
interface Drawn {
  x: number;
  z: number;
  yaw: number;
}

function drawCar(
  meshes: CarMeshes,
  { state, spec, color, instance }: ArenaCar,
  drawn: Drawn,
): void {
  const mesh = meshes[color];
  if (!mesh) return;
  if (drawn.x === state.x && drawn.z === state.z && drawn.yaw === state.yaw) return;
  drawn.x = state.x;
  drawn.z = state.z;
  drawn.yaw = state.yaw;
  place.set(state.x, spec.surfaceY, state.z);
  turn.setFromAxisAngle(Y_AXIS, state.yaw);
  mesh.setMatrixAt(instance, matrix.compose(place, turn, UNIT));
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * The bumper cars (stage 18, docs/adr/0020): every frame it steps the arena as the character's
 * activity asks (`stepArena`: a round while the visitor drives, else the cars go back to their
 * places) and puts the cars where they have got to, before the activity seats the driver in the red
 * one (`FRAME_PRIORITY.vehicle`). Nothing is allocated per frame.
 */
export function ArenaDriver({ life, sim, districts, active }: ArenaDriverProps) {
  const reducedMotion = useReducedMotion();
  const seenRevision = useRef(-1);
  const meshes = useRef<CarMeshes>({});
  const drawn = useRef<Drawn[]>([]);

  useEffect(() => {
    seenRevision.current = -1;
  }, [life]);

  useFrame((_, delta) => {
    // The fun fair was built or torn down (or the world rebuilt): find the cars again.
    if (seenRevision.current !== districts.revision) {
      seenRevision.current = districts.revision;
      meshes.current = findMeshes(districts.groups.get("lunapark"));
      drawn.current = life.arena.cars.map(() => ({ x: NaN, z: NaN, yaw: NaN }));
    }
    if (!active) return;
    const dt = Math.min(delta, MAX_FRAME_DT_S);
    stepArena(life.arena, vehicleModeOf(sim, "bumper"), dt, reducedMotion);
    let index = 0;
    for (const car of life.arena.cars) {
      const last = drawn.current[index];
      if (last) drawCar(meshes.current, car, last);
      index += 1;
    }
  }, FRAME_PRIORITY.vehicle);

  return null;
}
