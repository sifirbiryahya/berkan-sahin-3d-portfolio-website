import { Group, Vector3 } from "three";

import { ADVENTURER_JOINTS, ADVENTURER_PARTS, type TricornPart } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import type { Station } from "@/config/gym";
import { ARM_LENGTH_M } from "@/config/park/fit";
import { createAdventurer } from "@/three/builders/createAdventurer";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { createPose, createPoseParams } from "../../character/pose";
import { applyPose, findRig, type AdventurerRig } from "../../character/rig";
import { exerciseBody, exercisePose, type ExerciseMoment } from "./body";
import { entryYaw, planGettingOn } from "./stage";

/**
 * The real skeleton, posed and placed like the frame loop does it, to measure the body against the
 * equipment (shared by the exercise tests). Test support: nothing in the scene imports it.
 */

const TRICORN_CORNERS = 3;
const FULL_TURN = Math.PI * 2;

export function createDummy() {
  const adventurer = createAdventurer(createFlatMaterialSet());
  const rig = findRig(adventurer);
  const scaled = new Group();
  scaled.scale.setScalar(CHARACTER.scale);
  scaled.add(adventurer);
  const holder = new Group();
  holder.add(scaled);
  const pose = createPose();
  const free = createPoseParams();
  /** Poses and places the body at a moment on a station, as the frame loop does. */
  const at = (stationData: Station, moment: ExerciseMoment, yaw = entryYaw(stationData)) => {
    const getting = planGettingOn(stationData, stationData.approach);
    applyPose(rig, exercisePose(stationData, moment, free, pose));
    exerciseBody(getting, moment, yaw, holder.position, holder.quaternion);
    holder.updateMatrixWorld(true);
  };
  return {
    rig,
    holder,
    at,
    /** Poses the body on a station `amount` of the way through a repetition, settled. */
    pose(stationData: Station, amount: number, cycle = 0) {
      at(stationData, { stage: { kind: "repeat", t: 1 }, amount, cycle });
    },
  };
}

const glove = new Vector3(0, -ARM_LENGTH_M.fore, 0);

/** The two hands (the glove at the end of each forearm) in the world. */
export function hands(rig: AdventurerRig): [Vector3, Vector3] {
  return [rig.forearmL.localToWorld(glove.clone()), rig.forearmR.localToWorld(glove.clone())];
}

function headJoint(): Vector3 {
  const joint = ADVENTURER_JOINTS.find((candidate) => candidate.name === "head");
  if (!joint) throw new Error("The adventurer has no head joint");
  return new Vector3(joint.at.x, joint.at.y, joint.at.z);
}

/** Points per edge of the grid that samples each triangle of the brim. */
const BRIM_SAMPLES = 4;

/** The brim's triangles in model space: both sheets (the lower one `thickness` under the upper), as the builder makes them. */
function brimTriangles(brim: TricornPart): Vector3[][] {
  const triangles: Vector3[][] = [];
  for (const drop of [0, brim.thickness]) {
    const y = brim.at.y - drop;
    const corners = Array.from({ length: TRICORN_CORNERS }, (_, k) => {
      const angle = (k / TRICORN_CORNERS) * FULL_TURN;
      return new Vector3(
        brim.at.x + brim.radius * Math.sin(angle),
        y,
        brim.at.z + brim.radius * Math.cos(angle),
      );
    });
    const middle = new Vector3(brim.at.x, y, brim.at.z);
    corners.forEach((corner, k) => {
      const next = corners[(k + 1) % TRICORN_CORNERS] ?? corner;
      const raised = new Vector3((corner.x + next.x) / 2, y + brim.lift, (corner.z + next.z) / 2);
      triangles.push([middle, corner, raised], [middle, raised, next]);
    });
  }
  return triangles;
}

/**
 * Points all over the hat's brim (both sheets, a grid on every triangle) in the world: what the
 * hat can touch. The crown stays inside the brim's reach, so the brim's points are the limit.
 */
export function hatBrimPoints(rig: AdventurerRig): Vector3[] {
  const brim = ADVENTURER_PARTS.find((part): part is TricornPart => part.shape === "tricorn");
  if (!brim) throw new Error("The adventurer has no tricorn hat");
  const joint = headJoint();
  const points: Vector3[] = [];
  for (const [a, b, c] of brimTriangles(brim)) {
    if (!a || !b || !c) continue;
    for (let i = 0; i <= BRIM_SAMPLES; i += 1) {
      for (let j = 0; j <= BRIM_SAMPLES - i; j += 1) {
        const u = i / BRIM_SAMPLES;
        const v = j / BRIM_SAMPLES;
        const point = new Vector3()
          .addScaledVector(a, 1 - u - v)
          .addScaledVector(b, u)
          .addScaledVector(c, v);
        points.push(rig.head.localToWorld(point.sub(joint)));
      }
    }
  }
  return points;
}
