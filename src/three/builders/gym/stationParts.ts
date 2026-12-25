import {
  Group,
  Matrix4,
  Vector3,
  type BufferGeometry,
  type Material,
  type Mesh,
  type Object3D,
} from "three";

import {
  EZ_BAR,
  EZ_STAND,
  FREE_WEIGHTS,
  GYM_NAMES,
  GYM_PART_SEEN_WITHIN_M,
  GYM_PLATFORM,
  GYM_STATIONS,
  HEX_DUMBBELL,
  gymMachine,
  type GymDetail,
  type MovingPart,
  type Station,
} from "@/config/gym";
import { itemPoint } from "@/config/park/equipment";
import { followPivots, type FollowedPivot } from "@/three/geometry/followPivots";
import { instanceMatrix } from "@/three/geometry/instantiate";
import { mergeOrThrow } from "@/three/geometry/merge";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { ModelSet } from "@/three/models/modelSet";

import { hangOnCable, partRest, partRestTurn } from "../../life/exercise/parts";
import { DISTRICT_DETAIL_FLAG } from "../contract";
import { movingMesh as plainMovingMesh } from "../park/batches";
import type { GymBatches } from "./batches";
import { dumbbellParts } from "./freeWeights";
import { paintedBox, tube } from "./kit";
import { machineMatrix } from "./machines";
import { barbellParts } from "./stations";

/**
 * The moving parts of the gym's stations (stage 16D): each on a pivot named as its part
 * (`GYM_NAMES`), at the place it rests; the exercise moves the pivot (`life/exercise/parts.ts`).
 * A part with a shape of its own is a mesh of one material on its pivot, its geometry around the
 * pivot and turned like its station. The equal weights (the six dumbbells, the two barbells) are
 * instances of one geometry that follow their pivots (stage 20A: a draw call each made the gym too
 * dear on a phone). None casts a shadow. Everything else of the gym is merged.
 */

const HALF = 1 / 2;
const QUARTER_TURN_DEG = 90;
const SIDES = [-1, 1] as const;

/** One hex dumbbell around its handle's middle, along z (a neutral grip: the raise), all in the flat material. */
function dumbbell(detail: GymDetail): BufferGeometry[] {
  const parts = dumbbellParts(
    { x: 0, y: 0 },
    { size: HEX_DUMBBELL.head.sizeTo, length: HEX_DUMBBELL.head.lengthTo },
    HEX_DUMBBELL.markColor,
    detail,
  );
  return [...parts.rubber, ...parts.metal];
}

/** Turns geometries about the pivot by `yawDeg`. */
function turned(parts: BufferGeometry[], yawDeg: number): BufferGeometry[] {
  const turn = instanceMatrix({ x: 0, y: 0, z: 0 }, yawDeg);
  for (const part of parts) part.applyMatrix4(turn);
  return parts;
}

/**
 * The weights that are equal from station to station and how each pivot turns its copy: a dumbbell
 * is built along z (the neutral grip of the raise) and lies across the hand (along the body's x) on
 * a press and a curl; a barbell is built along x.
 */
function sharedWeight(
  station: Station,
  part: MovingPart,
): { kind: "dumbbell" | "barbell"; yawDeg: number } | null {
  const yawDeg = station.item.yawDeg;
  switch (part.name) {
    case GYM_NAMES.barbell:
    case GYM_NAMES.squatBarbell:
      return { kind: "barbell", yawDeg };
    case GYM_NAMES.pressDumbbellLeft:
    case GYM_NAMES.pressDumbbellRight:
    case GYM_NAMES.curlDumbbellLeft:
    case GYM_NAMES.curlDumbbellRight:
      return { kind: "dumbbell", yawDeg: yawDeg + QUARTER_TURN_DEG };
    case GYM_NAMES.raiseDumbbellLeft:
    case GYM_NAMES.raiseDumbbellRight:
      return { kind: "dumbbell", yawDeg };
    default:
      return null;
  }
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

/**
 * A part of a baked machine around its pivot (it is baked where it rests, at the machine's zero), or
 * nothing when the model did not load; the lat pulldown then has a plain bar of its size.
 */
function bakedParts(
  station: Station,
  part: MovingPart,
  pivot: Vector3,
  detail: GymDetail,
  models?: ModelSet,
): BufferGeometry[] {
  if (!part.baked) throw new Error(`The gym has no moving part "${part.name}"`);
  const machine = gymMachine(part.baked.machineId);
  if (models?.has(machine.model) && models.partsOf(machine.model).includes(part.baked.part)) {
    const matrix = machineMatrix(machine, GYM_PLATFORM.lift);
    matrix.premultiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    return [models.geometryOf(machine.model, part.baked.part).applyMatrix4(matrix)];
  }
  if (part.name !== GYM_NAMES.latBar) return [];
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

/** The meshes of one moving part that has a shape of its own (in the pivot's frame). */
function partMeshes(
  station: Station,
  part: MovingPart,
  pivot: Vector3,
  mats: MaterialSet,
  detail: GymDetail,
  models?: ModelSet,
) {
  if (part.name === GYM_NAMES.ezBar) {
    const bar = turned(ezBarParts(detail), station.item.yawDeg);
    return [movingMesh(`${part.name}:mesh`, bar, mats, mats.metal)];
  }
  const parts = bakedParts(station, part, pivot, detail, models);
  return parts.length > 0 ? [movingMesh(`${part.name}:mesh`, parts, mats)] : [];
}

/** From far off (the fun fair, the square) a moving part of the gym is not drawn. */
function seenFromNear<T extends Mesh>(mesh: T): T {
  mesh.userData[DISTRICT_DETAIL_FLAG] = GYM_PART_SEEN_WITHIN_M;
  return mesh;
}

function movingMesh(...args: Parameters<typeof plainMovingMesh>): Mesh {
  return seenFromNear(plainMovingMesh(...args));
}

/** The equal weights as one draw call each (a barbell two: its plates and its bar). */
function sharedMeshes(
  dumbbells: readonly FollowedPivot[],
  barbells: readonly FollowedPivot[],
  mats: MaterialSet,
  detail: GymDetail,
  models?: ModelSet,
): Mesh[] {
  const draw = (
    name: string,
    parts: BufferGeometry[],
    material: Material,
    pivots: readonly FollowedPivot[],
  ) => seenFromNear(followPivots(name, mergeOrThrow(parts, name), material, pivots));
  const { flat, metal } = barbellParts(detail, models, 0);
  return [
    draw(GYM_NAMES.dumbbells, dumbbell(detail), mats.flat, dumbbells),
    draw(GYM_NAMES.barbells, flat, mats.flat, barbells),
    draw(GYM_NAMES.barbellBars, metal, mats.metal, barbells),
  ];
}

/** The cable a part hangs on, one metre long: the exercise stretches it (`hangOnCable`). */
function addCable(
  station: Station,
  cable: NonNullable<MovingPart["cable"]>,
  pivot: Group,
  mats: MaterialSet,
  detail: GymDetail,
): void {
  const from = itemPoint(station.item, cable.from);
  const rope = tube(
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    cable.radiusM,
    detail.thinSides,
    cable.color,
  );
  hangOnCable(
    pivot,
    movingMesh(`${pivot.name}:cable`, [rope], mats),
    new Vector3(from.x, cable.from.y, from.z),
  );
}

/**
 * Every station's moving parts on their pivots, at rest, and after them the meshes of the equal
 * weights, which follow their pivots (they must come after them: `followPivots`). Built on every
 * tier (a station is always built whole).
 */
export function createStationParts(
  mats: MaterialSet,
  detail: GymDetail,
  models?: ModelSet,
): Object3D[] {
  const pivots: Group[] = [];
  const weights: Record<"dumbbell" | "barbell", FollowedPivot[]> = { dumbbell: [], barbell: [] };
  for (const station of GYM_STATIONS) {
    for (const part of station.moving) {
      const pivot = new Group();
      pivot.name = part.name;
      partRest(station, part, pivot.position);
      partRestTurn(station, part, pivot.quaternion);
      const shared = sharedWeight(station, part);
      if (shared) {
        const local = instanceMatrix({ x: 0, y: 0, z: 0 }, shared.yawDeg);
        weights[shared.kind].push({ node: pivot, local });
      } else {
        pivot.add(...partMeshes(station, part, pivot.position, mats, detail, models));
      }
      if (part.cable) addCable(station, part.cable, pivot, mats, detail);
      pivots.push(pivot);
    }
  }
  return [...pivots, ...sharedMeshes(weights.dumbbell, weights.barbell, mats, detail, models)];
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
