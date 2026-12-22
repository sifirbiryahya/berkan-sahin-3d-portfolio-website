import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { degToRad } from "@/lib/geometry";

import { createPose, createPoseParams, poseAt, type Posture, type PoseParams } from "./pose";

const POSTURES = CHARACTER.pose.postures;
const GYM_POSTURES = ["pullup", "benchPress", "situp"] as const satisfies readonly Posture[];
/** The real gym's postures (stage 16D): the mount seats, lays or reclines the body on these. */
const MOUNTED_16D = [
  "shoulderPress",
  "pecDeck",
  "latPulldown",
  "seatedRow",
  "legPress",
  "legExtension",
  "legCurl",
  "bike",
] as const satisfies readonly Posture[];
/** …and on these it stands on its own feet (on the floor or the treadmill's deck). */
const STANDING_16D = [
  "squat",
  "lateralRaise",
  "dumbbellCurl",
  "ezCurl",
  "treadmill",
] as const satisfies readonly Posture[];
/** The cardio runs on its own clock, not on the repetition. */
const CYCLING_16D = ["treadmill", "bike"] as const satisfies readonly Posture[];
const ALL_GYM: readonly Posture[] = [...GYM_POSTURES, ...MOUNTED_16D, ...STANDING_16D];
const REPS_16D: readonly Posture[] = [...MOUNTED_16D, ...STANDING_16D].filter(
  (posture) => !(CYCLING_16D as readonly Posture[]).includes(posture),
);
/** Angles equal to this many digits (radians). */
const DIGITS = 9;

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
    // Nearly straight at the top; the elbow well bent with the bar at the chest.
    expect(Math.abs(up.forearmL.x)).toBeLessThan(degToRad(35));
    expect(Math.abs(down.forearmL.x)).toBeGreaterThan(degToRad(80));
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
    for (const posture of ALL_GYM) {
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

describe("the real gym's postures (stage 16D)", () => {
  it("float on the machines: the hips keep their height, since the mount seats or reclines the body", () => {
    for (const posture of MOUNTED_16D) {
      for (const rep of [0, 0.5, 1]) {
        expect(into(posture, rep).hipsOffset.y, `${posture} ${rep}`).toBe(0);
      }
    }
  });

  it("stand on their own feet with the free weights and on the treadmill: the hips sink to the legs", () => {
    for (const posture of STANDING_16D) {
      for (const rep of [0, 0.5, 1]) {
        expect(into(posture, rep).hipsOffset.y, `${posture} ${rep}`).toBeLessThanOrEqual(0);
      }
    }
    // The squat goes down with the repetition.
    expect(into("squat", 1).hipsOffset.y).toBeLessThan(into("squat", 0).hipsOffset.y - 0.2);
  });

  it("move with the repetition: the start and the peak differ", () => {
    for (const posture of REPS_16D) {
      const start = into(posture, 0);
      const peak = into(posture, 1);
      expect(start, posture).not.toEqual(peak);
    }
  });

  it("move both arms alike (mirrored), except the cardio's swinging arms", () => {
    for (const posture of REPS_16D) {
      for (const rep of [0, 0.5, 1]) {
        const pose = into(posture, rep);
        const label = `${posture} ${rep}`;
        expect(pose.upperArmL.x, label).toBeCloseTo(pose.upperArmR.x, DIGITS);
        expect(pose.upperArmL.z, label).toBeCloseTo(-pose.upperArmR.z, DIGITS);
        expect(pose.forearmL.x, label).toBeCloseTo(pose.forearmR.x, DIGITS);
        expect(pose.forearmL.z, label).toBeCloseTo(-pose.forearmR.z, DIGITS);
      }
    }
  });

  it("run the cardio by its own cycle (the exercise's clock, still under reduced motion)", () => {
    for (const posture of CYCLING_16D) {
      const now = into(posture, 0, { exerciseCycle: 0 });
      const quarter = into(posture, 0, { exerciseCycle: Math.PI / 2 });
      expect(quarter.thighL.x, posture).not.toBeCloseTo(now.thighL.x, 3);
      expect(into(posture, 0, { exerciseCycle: Math.PI * 2 }).thighL.x, posture).toBeCloseTo(
        now.thighL.x,
        6,
      );
      // The legs take turns.
      expect(quarter.thighL.x, posture).not.toBeCloseTo(quarter.thighR.x, 3);
      // Time alone moves nothing: the visit's clock stands still under reduced motion.
      const still = into(posture, 0, { timeS: 1, reducedMotion: true });
      expect(still, posture).toEqual(into(posture, 0, { timeS: 0, reducedMotion: true }));
    }
  });

  it("lat pulldown: the hands stay at the grip's width, the elbows come down to the sides", () => {
    const top = into("latPulldown", 0);
    const bottom = into("latPulldown", 1);
    // Overhead the arms are raised far out; at the bar's low point the upper arms come down.
    expect(top.upperArmL.z).toBeGreaterThan(bottom.upperArmL.z);
    expect(bottom.forearmL.z).toBeGreaterThan(top.forearmL.z);
    expect(top.torso.x).toBeCloseTo(degToRad(POSTURES.latPulldown.torsoDeg), DIGITS);
  });
});

describe("one pose reused from frame to frame (the character's, the hands')", () => {
  it.each(ALL_GYM)("%s leaves nothing behind once it has faded out", (posture) => {
    const reused = createPose();
    for (const postureBlend of [0.5, 1, 1, 0.5]) {
      poseAt(params({ posture, postureBlend, exerciseRep: 1 }), reused);
    }
    poseAt(params({ posture, postureBlend: 0 }), reused);
    expect(reused).toEqual(poseAt(params({ posture, postureBlend: 0 })));
    expect(poseAt(params(), reused)).toEqual(poseAt(params()));
  });
});
