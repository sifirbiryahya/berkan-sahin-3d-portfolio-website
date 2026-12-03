import { Group, Matrix4, type BufferGeometry, type Vector3 } from "three";

import {
  EZ_BAR,
  EZ_STAND,
  FREE_WEIGHTS,
  GYM_NAMES,
  GYM_PLATFORM,
  GYM_STATIONS,
  HEX_DUMBBELL,
  LAT_BAR_PART,
  gymMachine,
  type GymDetail,
  type MovingPart,
  type Station,
} from "@/config/gym";
import { degToRad } from "@/lib/geometry";
import { instanceMatrix } from "@/three/geometry/instantiate";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { partRest } from "../../life/exercise/parts";
import { movingMesh } from "../park/batches";
import type { GymBatches } from "./batches";
import { dumbbellParts } from "./freeWeights";
import { paintedBox, tube } from "./kit";
import { machineMatrix } from "./machines";
import { barbellParts } from "./stations";

/**
 * The moving parts of the gym's stations (stage 16D): each on a pivot named as its part
 * (`GYM_NAMES`), at the place it rests, its geometry around the pivot and turned like its station.
 * Each is one mesh of one material (the barbells two: plates and bar), casting no shadow; the
 * exercise moves the pivot (`life/exercise/parts.ts`). Everything else of the gym is merged.
 */

const HALF = 1 / 2;
const QUARTER_TURN_DEG = 90;
const SIDES = [-1, 1] as const;

/** One hex dumbbell around its handle's middle, along z (a neutral grip: the raise), all in the flat material. */
function dumbbell(detail: GymDetail): BufferGeometry[] {
  const parts = dumbbellParts(
    { x: 0, y: 0 },
    { size: HEX_DUMBBELL.head.sizeTo, length: HEX_DUMBBELL.head.lengthTo },
    HEX_DUMBBELL.markColors[0],
    detail,
  );
  return [...parts.rubber, ...parts.metal];
}

/** Turns geometries about the pivot by `yawDeg` (and moves them by `shift` first). */
function turned(parts: BufferGeometry[], yawDeg: number, shift?: Matrix4): BufferGeometry[] {
  const turn = instanceMatrix({ x: 0, y: 0, z: 0 }, yawDeg);
  if (shift) turn.multiply(shift);
  for (const part of parts) part.applyMatrix4(turn);
  return parts;
}

/** A dumbbell held across the hand (its handle along the body's x: a press, a curl). */
function dumbbellAcross(detail: GymDetail): BufferGeometry[] {
  const across = new Matrix4().makeRotationY(degToRad(QUARTER_TURN_DEG));
  return dumbbell(detail).map((part) => part.applyMatrix4(across));
}

/** The EZ bar along x around its middle: the cambered grip, the sleeves, a plate and a collar each side. */
function ezBarParts(detail: GymDetail): BufferGeometry[] {
  const { radiusM, camber, sleeve, plate, collar } = EZ_BAR;
  const parts: BufferGeometry[] = [];
  for (const side of SIDES) {
    for (let index = 1; index < camber.length; index += 1) {
      const from = camber[index - 1];
      const to = camber[index];
      if (!from || !to) continue;
      parts.push(
        tube(
          { x: side * from.x, y: 0, z: from.z },
          { x: side * to.x, y: 0, z: to.z },
          radiusM,
          detail.thinSides,
          EZ_BAR.color,
          true,
        ),
      );
    }
    parts.push(
      tube(
        { x: side * sleeve.fromM, y: 0, z: 0 },
        { x: side * sleeve.toM, y: 0, z: 0 },
        sleeve.radiusM,
        detail.thinSides,
        EZ_BAR.color,
        true,
      ),
      tube(
        { x: side * (plate.atM - plate.thicknessM * HALF), y: 0, z: 0 },
        { x: side * (plate.atM + plate.thicknessM * HALF), y: 0, z: 0 },
        plate.radiusM,
        detail.roundSides,
        EZ_BAR.plateColor,
        true,
      ),
      tube(
        { x: side * (collar.atM - collar.lengthM * HALF), y: 0, z: 0 },
        { x: side * (collar.atM + collar.lengthM * HALF), y: 0, z: 0 },
        collar.radiusM,
        detail.thinSides,
        EZ_BAR.collarColor,
        true,
      ),
    );
  }
  return parts;
}

/** The lat pulldown's bar: the baked model's `bar` part, or a plain bar of its size without it. */
function latBarParts(
  station: Station,
  pivot: Vector3,
  detail: GymDetail,
  models?: ModelSet,
): BufferGeometry[] {
  const machine = gymMachine("lat-pulldown");
  if (models?.has(machine.model) && models.partsOf(machine.model).includes(LAT_BAR_PART)) {
    const matrix = machineMatrix(machine, GYM_PLATFORM.lift);
    matrix.premultiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    return [models.geometryOf(machine.model, LAT_BAR_PART).clone().applyMatrix4(matrix)];
  }
  const half = EZ_BAR.sleeve.toM;
  return turned(
    [
      tube(
        { x: -half, y: 0, z: 0 },
        { x: half, y: 0, z: 0 },
        EZ_BAR.sleeve.radiusM,
        detail.thinSides,
        EZ_BAR.color,
        true,
      ),
    ],
    station.item.yawDeg,
  );
}

/** The meshes of one moving part (in the pivot's frame) and their materials. */
function partMeshes(
  station: Station,
  part: MovingPart,
  pivot: Vector3,
  mats: MaterialSet,
  detail: GymDetail,
  models?: ModelSet,
) {
  const yaw = station.item.yawDeg;
  switch (part.name) {
    case GYM_NAMES.barbell:
    case GYM_NAMES.squatBarbell: {
      const parts = barbellParts(detail, models, yaw);
      return [
        movingMesh(`${part.name}:mesh`, parts.flat, mats),
        movingMesh(`${part.name}:metal`, parts.metal, mats, mats.metal),
      ];
    }
    case GYM_NAMES.pressDumbbellLeft:
    case GYM_NAMES.pressDumbbellRight:
    case GYM_NAMES.curlDumbbellLeft:
    case GYM_NAMES.curlDumbbellRight:
      return [movingMesh(`${part.name}:mesh`, turned(dumbbellAcross(detail), yaw), mats)];
    case GYM_NAMES.raiseDumbbellLeft:
    case GYM_NAMES.raiseDumbbellRight:
      return [movingMesh(`${part.name}:mesh`, turned(dumbbell(detail), yaw), mats)];
    case GYM_NAMES.ezBar:
      return [movingMesh(`${part.name}:mesh`, turned(ezBarParts(detail), yaw), mats, mats.metal)];
    case GYM_NAMES.latBar:
      return [movingMesh(`${part.name}:mesh`, latBarParts(station, pivot, detail, models), mats)];
    default:
      throw new Error(`The gym has no moving part "${part.name}"`);
  }
}

/**
 * Every station's moving parts on their pivots, at rest. Built on every tier (a station is always
 * built whole).
 */
export function createStationParts(
  mats: MaterialSet,
  detail: GymDetail,
  models?: ModelSet,
): Group[] {
  const pivots: Group[] = [];
  for (const station of GYM_STATIONS) {
    for (const part of station.moving) {
      const pivot = new Group();
      pivot.name = part.name;
      partRest(station, part, pivot.position);
      pivot.add(...partMeshes(station, part, pivot.position, mats, detail, models));
      pivots.push(pivot);
    }
  }
  return pivots;
}

/** The EZ bar's stand in front of the EZ curl's spot: two posts on feet, a hook each (static, merged). */
export function addEzStand(batches: GymBatches): void {
  const item = FREE_WEIGHTS.ezCurl;
  const { postSizeM, footM, halfWidthM, hook, color, hookColor } = EZ_STAND;
  const z = FREE_WEIGHTS.ezStand.frontM;
  // The hook's top is where the bar's underside lies; the post stops under the hook.
  const hookTop = FREE_WEIGHTS.ezStand.hookY - EZ_BAR.radiusM;
  const top = hookTop - hook.sizeM;
  const matrix = instanceMatrix({ x: item.at.x, y: GYM_PLATFORM.lift, z: item.at.z }, item.yawDeg);
  for (const side of SIDES) {
    const x = side * halfWidthM;
    batches.flat.add(
      paintedBox({ x: postSizeM, y: top, z: postSizeM }, { x, y: top * HALF, z }, color, ["ny"]),
      matrix,
    );
    batches.flat.add(
      paintedBox(
        { x: footM.size, y: footM.size, z: footM.length },
        { x, y: footM.size * HALF, z },
        color,
      ),
      matrix,
    );
    batches.metal.add(
      paintedBox(
        { x: hook.sizeM, y: hook.sizeM, z: hook.reachM },
        { x, y: top + hook.sizeM * HALF, z },
        hookColor,
      ),
      matrix,
    );
  }
}
