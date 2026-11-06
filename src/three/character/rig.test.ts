import { describe, expect, it } from "vitest";

import { ADVENTURER_JOINTS } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";

import { createAdventurer, disposeAdventurer } from "../builders/createAdventurer";
import { createFlatMaterialSet } from "../materials/createMaterialSet";
import { createPose, createPoseParams, poseAt } from "./pose";
import { applyPose, findRig } from "./rig";

describe("findRig and applyPose", () => {
  const materials = createFlatMaterialSet();

  it("finds a bone for every joint", () => {
    const adventurer = createAdventurer(materials);
    const rig = findRig(adventurer);
    for (const { name } of ADVENTURER_JOINTS) expect(rig[name].name).toBe(name);
    disposeAdventurer(adventurer, materials);
  });

  it("fails loudly when a joint is missing", () => {
    const adventurer = createAdventurer(materials);
    adventurer.getObjectByName("sword")?.removeFromParent();
    expect(() => findRig(adventurer)).toThrow(/sword/);
    disposeAdventurer(adventurer, materials);
  });

  it("writes the pose into the bones, hips offset included, and nothing else", () => {
    const adventurer = createAdventurer(materials);
    const bones = findRig(adventurer);
    const params = createPoseParams();
    params.walkBlend = 1;
    params.walkPhase = 1;
    params.speedMps = CHARACTER.motion.maxSpeedMps;
    const pose = poseAt(params, createPose());
    const rest = bones.hips.position.y;

    applyPose(bones, pose);

    expect(bones.thighL.rotation.x).toBeCloseTo(pose.thighL.x);
    expect(bones.upperArmR.rotation.z).toBeCloseTo(pose.upperArmR.z);
    expect(bones.hips.position.y).toBeCloseTo(rest + pose.hipsOffset.y);
    // The bones keep their places relative to their parents.
    expect(bones.shinL.position.y).toBeLessThan(0);
    disposeAdventurer(adventurer, materials);
  });
});
