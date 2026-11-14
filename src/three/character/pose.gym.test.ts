import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { degToRad } from "@/lib/geometry";

import { createPose, createPoseParams, poseAt, type Posture, type PoseParams } from "./pose";

const POSTURES = CHARACTER.pose.postures;
const GYM_POSTURES = ["pullup", "benchPress", "situp"] as const satisfies readonly Posture[];

function params(overrides: Partial<PoseParams> = {}): PoseParams {
  return { ...createPoseParams(), ...overrides };
}

function into(posture: Posture, exerciseRep: number, overrides: Partial<PoseParams> = {}) {
  return poseAt(params({ posture, postureBlend: 1, exerciseRep, ...overrides }));
}

describe("the gym's postures (docs/adr/0019, 12D)", () => {
  it("float: the hips keep their height, since the mount hangs or lays the body down", () => {
    for (const posture of GYM_POSTURES) {
      for (const rep of [0, 0.5, 1]) {
        expect(into(posture, rep).hipsOffset.y, `${posture} ${rep}`).toBe(0);
      }
    }
    // A sitter does sink its hips to meet the folded legs.
    expect(poseAt(params({ posture: "sit", postureBlend: 1 })).hipsOffset.y).toBeLessThan(0);
  });

  it("put the feet on the ground once the mount is gone and the posture fades out", () => {
    // Standing up from the sit-up bench: half out of the posture, no mount any more.
    const fading = into("situp", 0.5, { postureBlend: 0.5, mounted: false });
    expect(fading.hipsOffset.y).toBeLessThan(0);
  });

  it("pull-up: hangs with straight arms at the start and bends the elbows and knees at the top", () => {
    const hang = into("pullup", 0);
    const top = into("pullup", 1);
    expect(hang.upperArmL.x).toBeCloseTo(degToRad(POSTURES.pullup.upperArmDeg.rest), 9);
    expect(hang.forearmL.x).toBeCloseTo(degToRad(POSTURES.pullup.forearmDeg.rest), 9);
    expect(top.upperArmL.x).toBeCloseTo(degToRad(POSTURES.pullup.upperArmDeg.peak), 9);
    expect(top.forearmR.x).toBeCloseTo(degToRad(POSTURES.pullup.forearmDeg.peak), 9);
    expect(top.shinL.x).toBeGreaterThan(hang.shinL.x);
    // Both arms do the same: the hands stay level on the bar.
    expect(top.upperArmL.x).toBeCloseTo(top.upperArmR.x, 9);
  });

  it("bench press: arms straight up at the start, bent with the bar low at the top; the shins hang", () => {
    const up = into("benchPress", 0);
    const down = into("benchPress", 1);
    expect(up.upperArmL.x).toBeCloseTo(degToRad(POSTURES.benchPress.upperArmDeg.rest), 9);
    expect(down.forearmL.x).toBeCloseTo(degToRad(POSTURES.benchPress.forearmDeg.peak), 9);
    expect(up.shinL.x).toBeCloseTo(degToRad(POSTURES.benchPress.shinDeg), 9);
    expect(up.thighL.x).toBeCloseTo(degToRad(POSTURES.benchPress.thighDeg), 9);
  });

  it("sit-up: the torso curls with the repetition, the knees stay bent, the hands are behind the head", () => {
    const flat = into("situp", 0);
    const curled = into("situp", 1);
    expect(flat.torso.x).toBeCloseTo(0, 9);
    expect(curled.torso.x).toBeCloseTo(degToRad(POSTURES.situp.torsoDeg.peak), 9);
    expect(curled.thighL.x).toBeCloseTo(flat.thighL.x, 9);
    expect(curled.upperArmL.z).toBeGreaterThan(0);
    expect(curled.upperArmR.z).toBeLessThan(0);
  });

  it("set the sole outright when lying down (the ankle does not level it), not when hanging", () => {
    expect(into("benchPress", 0).footL.x).toBeCloseTo(degToRad(POSTURES.benchPress.footDeg), 9);
    expect(into("situp", 1).footR.x).toBeCloseTo(degToRad(POSTURES.situp.footDeg), 9);
    const hanging = into("pullup", 0);
    expect(hanging.footL.x).toBeCloseTo(
      -(hanging.thighL.x + hanging.shinL.x) * CHARACTER.pose.walk.ankleLevel,
      9,
    );
  });

  it("ease in from the standing pose with the blend (0 = standing)", () => {
    for (const posture of GYM_POSTURES) {
      const standing = poseAt(params());
      const halfway = poseAt(params({ posture, postureBlend: 0.5, exerciseRep: 1 }));
      const full = into(posture, 1);
      const midway = (standing.thighL.x + full.thighL.x) / 2;
      expect(halfway.thighL.x, posture).toBeCloseTo(midway, 9);
      expect(
        poseAt(params({ posture, postureBlend: 0, exerciseRep: 1 })).upperArmL.x,
        posture,
      ).toBeCloseTo(standing.upperArmL.x, 9);
    }
  });

  it("are deterministic and write into the pose they are given", () => {
    const out = createPose();
    const input = params({ posture: "situp", postureBlend: 1, exerciseRep: 0.37, timeS: 3 });
    const result = poseAt(input, out);
    expect(result).toBe(out);
    expect(poseAt({ ...input })).toEqual(result);
  });

  it("clamp the repetition to 0..1", () => {
    expect(into("pullup", 3).upperArmL.x).toBeCloseTo(into("pullup", 1).upperArmL.x, 9);
    expect(into("pullup", -2).upperArmL.x).toBeCloseTo(into("pullup", 0).upperArmL.x, 9);
  });
});
