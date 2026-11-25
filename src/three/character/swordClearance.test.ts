import { Group, Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { ADVENTURER_JOINTS, ADVENTURER_PARTS, type BoxPart } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import { SLIDE } from "@/config/park";
import { degToRad } from "@/lib/geometry";
import { createAdventurer } from "@/three/builders/createAdventurer";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { createPose, createPoseParams, poseAt, type Posture } from "./pose";
import { applyPose, findRig } from "./rig";

/**
 * The sword against the low seats (stage 15E'), measured on the real skeleton: on a seesaw and on
 * a chute the hips rest on the seat's plane (the hips joint is the seat), so no part of the sword
 * may hang below that plane (it stood in the plank, the ground and the chute's rail), and on the
 * chute it must stay between the walls.
 */

const SWORD_JOINT = ADVENTURER_JOINTS.find((joint) => joint.name === "sword");
const HIPS_JOINT = ADVENTURER_JOINTS.find((joint) => joint.name === "hips");
const BOX_CORNERS = [-1, 1];
/**
 * The sword's cross guard may dip this far under the seat's plane (it is upright and its end is
 * the lowest point; the plank's and the chute's surface hide 3 cm), and its widest part keeps this
 * far inside the chute's walls (metres).
 */
const PLANE_TOLERANCE_M = 0.03;
const WALL_MARGIN_M = 0.02;

/** The corners of every sword box in the sword joint's frame at rest, tilted as the builder tilts them. */
function swordCorners(): Vector3[] {
  if (!SWORD_JOINT) throw new Error("no sword joint");
  const pivot = SWORD_JOINT.at;
  const corners: Vector3[] = [];
  for (const part of ADVENTURER_PARTS) {
    if (part.bone !== "sword" || part.shape !== "box") continue;
    const box: BoxPart = part;
    const tilt = new Matrix4().makeRotationFromEuler(
      new Group().rotation.set(degToRad(box.tilt?.xDeg ?? 0), 0, degToRad(box.tilt?.zDeg ?? 0)),
    );
    for (const sx of BOX_CORNERS) {
      for (const sy of BOX_CORNERS) {
        for (const sz of BOX_CORNERS) {
          const corner = new Vector3(
            box.at.x + (sx * box.size.x) / 2 - pivot.x,
            box.at.y + (sy * box.size.y) / 2 - pivot.y,
            box.at.z + (sz * box.size.z) / 2 - pivot.z,
          );
          corners.push(corner.applyMatrix4(tilt));
        }
      }
    }
  }
  return corners;
}

/** The sword's corners in the world with the body in `posture`, the root at the origin facing +z. */
function swordInWorld(posture: Posture): { hipsY: number; points: Vector3[] } {
  const adventurer = createAdventurer(createFlatMaterialSet());
  const rig = findRig(adventurer);
  const scaled = new Group();
  scaled.scale.setScalar(CHARACTER.scale);
  scaled.add(adventurer);
  const holder = new Group();
  holder.add(scaled);
  applyPose(rig, poseAt({ ...createPoseParams(), posture, postureBlend: 1 }, createPose()));
  holder.updateMatrixWorld(true);
  return {
    hipsY: rig.hips.getWorldPosition(new Vector3()).y,
    points: swordCorners().map((corner) => rig.sword.localToWorld(corner)),
  };
}

describe("the sword on the low seats", () => {
  it("keeps clear of the ground, the plank and the chute (no deeper than the seat's plane) on a seesaw or a chute", () => {
    for (const posture of ["seesaw", "slide"] as const) {
      const { hipsY, points } = swordInWorld(posture);
      const lowest = Math.min(...points.map((point) => point.y));
      expect(lowest, posture).toBeGreaterThanOrEqual(hipsY - PLANE_TOLERANCE_M);
    }
  });

  it("stays between the chute's walls while sliding", () => {
    const { points } = swordInWorld("slide");
    const inner = SLIDE.chute.width / 2 - SLIDE.chute.wallThickness;
    const widest = Math.max(...points.map((point) => Math.abs(point.x)));
    expect(widest).toBeLessThanOrEqual(inner - WALL_MARGIN_M);
  });

  it("still hangs from the belt when standing (the rest pose is untouched)", () => {
    const { hipsY, points } = swordInWorld("stand");
    expect(Math.min(...points.map((point) => point.y))).toBeLessThan(hipsY);
    expect(HIPS_JOINT).toBeDefined();
  });
});
