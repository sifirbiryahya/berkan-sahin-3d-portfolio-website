import { Matrix4 } from "three";

import {
  GYM_MACHINES,
  GYM_MACHINE_DETAIL,
  GYM_MODEL_BOUNDS,
  GYM_MODEL_SCALE,
  GYM_PLATFORM,
  HEX_DUMBBELL,
  gymDetail,
  type GymDetail,
  type GymMachine,
  type GymModelId,
} from "@/config/gym";
import { MODEL_BODY_PART } from "@/config/models";
import { degToRad } from "@/lib/geometry";

import type { MeshBatch } from "@/three/geometry/batch";
import type { ModelSet } from "@/three/models/modelSet";

import { isBuilt } from "../park/decor";
import { batchOfMaterial, fineBatches, type GymBatches } from "./batches";
import { dumbbellParts } from "./freeWeights";
import { paintedBox } from "./kit";

const HALF = 1 / 2;
/** The part of a baked gym model that is chrome and steel (docs/adr/0023): the gym's metal mesh. */
export const METAL_PART = "metal";

const turn = new Matrix4();
const scale = new Matrix4();
const shift = new Matrix4();

/**
 * The matrix that puts a machine's model into the world: moved by its anchor, scaled to the
 * character (`GYM_MODEL_SCALE`), turned in its item frame and placed by the item (as
 * `machinePoint` of the config does for single points), standing `lift` over the ground.
 */
export function machineMatrix(machine: GymMachine, lift: number, target = new Matrix4()): Matrix4 {
  target.makeTranslation(machine.item.at.x, lift, machine.item.at.z);
  target.multiply(turn.makeRotationY(degToRad(machine.item.yawDeg + machine.turnDeg)));
  target.multiply(scale.makeScale(GYM_MODEL_SCALE, GYM_MODEL_SCALE, GYM_MODEL_SCALE));
  return target.multiply(shift.makeTranslation(-machine.anchor.x, 0, -machine.anchor.z));
}

/**
 * The gym mesh a part of a baked model joins: the body the mesh of the manifest's material, the
 * `metal` part the chrome mesh; any other part (a piece cut out by a box, or a see-through cover)
 * stands with the body. A cover must not join the gym's glass mesh: that one glows at night.
 */
function batchOfPart(batches: GymBatches, models: ModelSet, id: string, part: string): MeshBatch {
  if (part === METAL_PART) return batches.metal;
  if (part === MODEL_BODY_PART) return batchOfMaterial(batches, models.materialOf(id));
  return batches.flat;
}

/** A stand-in for a model that did not load: a dark box of its size (model space), on the floor. */
function standIn(model: GymModelId) {
  const { min, max } = GYM_MODEL_BOUNDS[model];
  return paintedBox(
    { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] },
    { x: (min[0] + max[0]) * HALF, y: (min[1] + max[1]) * HALF, z: (min[2] + max[2]) * HALF },
    GYM_MACHINE_DETAIL.standIn.color,
  );
}

/**
 * The locker door's detail, lost with the texture: vent slats near its top and a handle (model
 * space, on the door face at the model's +z).
 */
function addLockerDetail(batches: GymBatches, matrix: Matrix4): void {
  const { doorZ, slats, slatColor, handle, handleColor } = GYM_MACHINE_DETAIL.locker;
  for (let index = 0; index < slats.count; index += 1) {
    batches.flat.add(
      paintedBox(
        { x: slats.widthM, y: slats.heightM, z: slats.depthM },
        { x: 0, y: slats.fromY + index * slats.pitchM, z: doorZ + slats.depthM * HALF },
        slatColor,
      ),
      matrix,
    );
  }
  batches.metal.add(
    paintedBox(
      { x: handle.widthM, y: handle.heightM, z: handle.depthM },
      { x: handle.x, y: handle.y, z: doorZ + handle.depthM * HALF },
      handleColor,
    ),
    matrix,
  );
}

/**
 * The dumbbells on a rack's trays (the rack's model is only its frame): a row on each tray, tilted
 * with it, growing along the row and from the top tray down.
 */
function addRackDumbbells(batches: GymBatches, machine: GymMachine, detail: GymDetail): void {
  const { perTray, pitchM, tiltDeg, trays } = GYM_MACHINE_DETAIL.dumbbellRack;
  const { sizeFrom, sizeTo, lengthFrom, lengthTo } = HEX_DUMBBELL.head;
  const rack = machineMatrix(machine, GYM_PLATFORM.lift);
  const last = perTray * trays.length - 1;
  trays.forEach((tray, row) => {
    // The tray's frame: the rack's, moved to the tray, tilted, and back from the model's scale.
    const matrix = rack
      .clone()
      .multiply(new Matrix4().makeTranslation(0, tray.y, tray.z))
      .multiply(new Matrix4().makeRotationX(-degToRad(tiltDeg)))
      .multiply(
        new Matrix4().makeScale(1 / GYM_MODEL_SCALE, 1 / GYM_MODEL_SCALE, 1 / GYM_MODEL_SCALE),
      );
    for (let index = 0; index < perTray; index += 1) {
      const share = (row * perTray + index) / last;
      const parts = dumbbellParts(
        { x: (index - (perTray - 1) * HALF) * pitchM, y: 0 },
        {
          size: sizeFrom + (sizeTo - sizeFrom) * share,
          length: lengthFrom + (lengthTo - lengthFrom) * share,
        },
        tray.mark,
        detail,
      );
      for (const part of parts.rubber) batches.flat.add(part, matrix);
      for (const part of parts.metal) batches.metal.add(part, matrix);
    }
  });
}

/**
 * One machine: every part of its baked model in the gym's meshes (no draw call of its own; the
 * parts a station moves are left to `stationParts.ts`), or a
 * stand-in of its size when the model did not load (tests without the files), the locker's door
 * detail and the dumbbells of a rack.
 */
export function addMachine(
  batches: GymBatches,
  machine: GymMachine,
  detail: GymDetail,
  models?: ModelSet,
): void {
  const matrix = machineMatrix(machine, GYM_PLATFORM.lift);
  if (models?.has(machine.model)) {
    for (const part of models.partsOf(machine.model)) {
      if (machine.moving?.includes(part)) continue;
      batchOfPart(batches, models, machine.model, part).add(
        models.geometryOf(machine.model, part),
        matrix,
      );
    }
  } else {
    batches.flat.add(standIn(machine.model), matrix);
  }
  if (machine.model === "gym-locker") addLockerDetail(batches, matrix);
  if (machine.model === "gym-dumbbell-rack") addRackDumbbells(batches, machine, detail);
}

/**
 * The machines of one zone (the platform's swapped pieces, or the hall's machines and decor). The
 * low tier leaves out the decor that is not `essential` (the spares, the incline press, the Roman
 * chair, the water cooler, one of the dumbbell racks); every station is built. With `split` (the
 * medium and high tiers) the low machines go to the fine meshes.
 */
export function addMachines(
  batches: GymBatches,
  zone: GymMachine["zone"],
  foliageScale: number,
  models?: ModelSet,
  split = false,
): void {
  const detail = gymDetail(foliageScale);
  const fine = split ? fineBatches(batches) : batches;
  for (const machine of GYM_MACHINES) {
    if (machine.zone !== zone || !isBuilt(machine.essential, foliageScale)) continue;
    addMachine(machine.lowProfile ? fine : batches, machine, detail, models);
  }
}
