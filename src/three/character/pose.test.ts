import { describe, expect, it } from "vitest";

import { ADVENTURER_JOINTS, ADVENTURER_LEG } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import { SIT_HIP_HEIGHT_M } from "@/config/squareLife";
import { FULL_TURN, degToRad } from "@/lib/geometry";

import {
  advanceWalkPhase,
  closeDoorPush,
  closeDoorRaised,
  createPose,
  createPoseParams,
  legForward,
  legReach,
  poseAt,
  runBlend,
  slideHipHeightM,
  strideAt,
  thighAmplitude,
  type Pose,
  type PoseParams,
} from "./pose";

const { idle, walk, reduced, gestures } = CHARACTER.pose;
const TOP_SPEED = CHARACTER.motion.maxSpeedMps;
const LEG_M = ADVENTURER_LEG.thighM + ADVENTURER_LEG.shinM;
const JOINTS = ADVENTURER_JOINTS.map((joint) => joint.name);

function params(overrides: Partial<PoseParams> = {}): PoseParams {
  return { ...createPoseParams(), ...overrides };
}

function walking(phase: number, overrides: Partial<PoseParams> = {}): PoseParams {
  return params({ walkBlend: 1, walkPhase: phase, speedMps: TOP_SPEED / 2, ...overrides });
}

function flat(pose: Pose): number[] {
  return [
    pose.hipsOffset.x,
    pose.hipsOffset.y,
    pose.hipsOffset.z,
    ...JOINTS.flatMap((name) => [pose[name].x, pose[name].y, pose[name].z]),
  ];
}

function expectSamePose(a: Pose, b: Pose): void {
  const left = flat(a);
  const right = flat(b);
  left.forEach((value, i) => expect(value).toBeCloseTo(right[i] ?? Number.NaN, 9));
}

describe("poseAt", () => {
  it("is deterministic: the same parameters always give the same pose", () => {
    const input = walking(1.3, { timeS: 4.2, gesture: "closeDoor", gestureProgress: 0.4 });
    expectSamePose(poseAt(input), poseAt({ ...input }));
  });

  it("writes into the pose it is given and returns that very object", () => {
    const out = createPose();
    const hips = out.hips;
    expect(poseAt(walking(1), out)).toBe(out);
    expect(out.hips).toBe(hips);
    expect(out.thighL.x).not.toBe(0);
  });

  it("has a rotation for every joint of the rig", () => {
    const pose = createPose();
    for (const name of JOINTS) expect(pose[name], name).toBeDefined();
  });
});

describe("idle", () => {
  it("stands with both feet flat on the ground: no leg angle and no hips offset in y", () => {
    const pose = poseAt(params({ timeS: 0 }));
    expect(pose.thighL.x).toBe(0);
    expect(pose.thighR.x).toBe(0);
    expect(pose.shinL.x).toBe(0);
    expect(pose.footL.x).toBeCloseTo(0);
    expect(pose.hipsOffset.y).toBeCloseTo(0);
  });

  it("holds the arms a little out, the elbows slightly bent", () => {
    const pose = poseAt(params({ timeS: 0 }));
    expect(pose.upperArmL.z).toBeCloseTo(degToRad(idle.armOutDeg));
    expect(pose.upperArmR.z).toBeCloseTo(-degToRad(idle.armOutDeg));
    expect(pose.forearmL.x).toBeCloseTo(-degToRad(idle.elbowDeg));
  });

  it("breathes, shifts its weight and moves the head slowly, all periodic", () => {
    const quarter = idle.breathPeriodS / 4;
    const up = poseAt(params({ timeS: quarter }));
    const down = poseAt(params({ timeS: quarter * 3 }));
    expect(up.torso.x).toBeCloseTo(degToRad(idle.breathTorsoDeg));
    expect(down.torso.x).toBeCloseTo(-degToRad(idle.breathTorsoDeg));

    const shifted = poseAt(params({ timeS: idle.shiftPeriodS / 4 }));
    expect(shifted.hipsOffset.x).toBeCloseTo(idle.shiftM);
    expect(poseAt(params({ timeS: idle.headPeriodS / 4 })).head.y).toBeCloseTo(
      degToRad(idle.headYawDeg),
    );

    // Each clock comes round after its own period.
    const t = 1.7;
    const base = poseAt(params({ timeS: t }));
    expect(poseAt(params({ timeS: t + idle.breathPeriodS })).torso.x).toBeCloseTo(base.torso.x, 9);
    expect(poseAt(params({ timeS: t + idle.shiftPeriodS })).hipsOffset.x).toBeCloseTo(
      base.hipsOffset.x,
      9,
    );
    expect(poseAt(params({ timeS: t + idle.headPeriodS })).head.y).toBeCloseTo(base.head.y, 9);
  });

  it("does not depend on the walk phase or the speed while the blend is 0", () => {
    const a = poseAt(params({ timeS: 2, walkPhase: 0.3, speedMps: 0 }));
    const b = poseAt(params({ timeS: 2, walkPhase: 5.1, speedMps: TOP_SPEED }));
    expectSamePose(a, b);
  });
});

describe("walk", () => {
  it("swings each arm against the leg on its side and bends the knee of the swinging leg", () => {
    for (let i = 1; i < 16; i += 1) {
      if (i === 8) continue;
      const pose = poseAt(walking((i / 16) * FULL_TURN));
      expect(Math.sign(pose.upperArmL.x)).toBe(-Math.sign(pose.thighL.x));
      expect(Math.sign(pose.upperArmR.x)).toBe(-Math.sign(pose.thighR.x));
      // Left and right are always on opposite sides of the cycle.
      expect(Math.sign(pose.thighL.x)).toBe(-Math.sign(pose.thighR.x));
    }
    // The knee bends while the leg swings forwards, never while it pushes back.
    const swinging = poseAt(walking(0));
    expect(swinging.shinL.x).toBeCloseTo(degToRad(walk.kneeBendDeg));
    expect(swinging.shinR.x).toBe(0);
  });

  it("is symmetric: half a cycle later the right side does what the left did", () => {
    for (let i = 0; i < 24; i += 1) {
      const phase = (i / 24) * FULL_TURN;
      const a = poseAt(walking(phase));
      const b = poseAt(walking(phase + Math.PI));
      expect(a.thighL.x).toBeCloseTo(b.thighR.x, 9);
      expect(a.thighR.x).toBeCloseTo(b.thighL.x, 9);
      expect(a.shinL.x).toBeCloseTo(b.shinR.x, 9);
      expect(a.footL.x).toBeCloseTo(b.footR.x, 9);
      expect(a.upperArmL.x).toBeCloseTo(b.upperArmR.x, 9);
      expect(a.forearmL.x).toBeCloseTo(b.forearmR.x, 9);
      // The twist of hips and shoulders is mirrored, the lean and the bob are not.
      expect(a.hips.y).toBeCloseTo(-b.hips.y, 9);
      expect(a.torso.y).toBeCloseTo(-b.torso.y, 9);
      expect(a.torso.x).toBeCloseTo(b.torso.x, 9);
      expect(a.hipsOffset.y).toBeCloseTo(b.hipsOffset.y, 9);
    }
  });

  it("counter-rotates the shoulders against the hips", () => {
    const pose = poseAt(walking(Math.PI / 2));
    expect(Math.sign(pose.torso.y)).toBe(-Math.sign(pose.hips.y));
    expect(Math.abs(pose.torso.y)).toBeGreaterThan(Math.abs(pose.hips.y));
  });

  it("leans forwards more the faster it goes", () => {
    const slow = poseAt(walking(1, { speedMps: 1 }));
    const fast = poseAt(walking(1, { speedMps: TOP_SPEED }));
    expect(fast.torso.x).toBeGreaterThan(slow.torso.x);
    expect(slow.torso.x).toBeGreaterThan(0);
  });

  it("does not depend on the idle clock once the blend is 1", () => {
    expectSamePose(poseAt(walking(2, { timeS: 0 })), poseAt(walking(2, { timeS: 3.3 })));
  });

  it("is continuous in the phase, including across the wrap", () => {
    const step = degToRad(1);
    const maxJumpRad = 0.05;
    let previous = flat(poseAt(walking(0)));
    for (let phase = step; phase <= FULL_TURN + step; phase += step) {
      const current = flat(poseAt(walking(phase % FULL_TURN)));
      current.forEach((value, i) =>
        expect(Math.abs(value - (previous[i] ?? 0))).toBeLessThan(maxJumpRad),
      );
      previous = current;
    }
  });

  it("keeps the lower foot on the ground: the hips only ever go down, by exactly what the legs need", () => {
    for (let i = 0; i < 48; i += 1) {
      const pose = poseAt(walking((i / 48) * FULL_TURN, { speedMps: TOP_SPEED }));
      expect(pose.hipsOffset.y).toBeLessThanOrEqual(1e-12);
      const lower = Math.max(
        legReach(pose.thighL.x, pose.shinL.x),
        legReach(pose.thighR.x, pose.shinR.x),
      );
      expect(pose.hipsOffset.y).toBeCloseTo(lower - LEG_M, 9);
    }
  });
});

describe("the walk phase follows the distance, so the feet do not slide", () => {
  it("advances one full turn per stride, whatever the frame rate", () => {
    const speed = TOP_SPEED / 2;
    const stride = strideAt(speed);
    expect(advanceWalkPhase(0, stride / 4, speed)).toBeCloseTo(FULL_TURN / 4);
    let dense = 0;
    for (let i = 0; i < 120; i += 1) dense = advanceWalkPhase(dense, (stride * 2) / 120, speed);
    expect(Math.min(dense, FULL_TURN - dense)).toBeCloseTo(0, 6);
    let sparse = 0;
    for (let i = 0; i < 6; i += 1) sparse = advanceWalkPhase(sparse, stride / 24, speed);
    expect(sparse).toBeCloseTo(FULL_TURN / 4, 6);
  });

  it("stays inside one turn", () => {
    const wrapped = advanceWalkPhase(FULL_TURN - 0.01, 3, TOP_SPEED);
    expect(wrapped).toBeLessThan(FULL_TURN);
    expect(wrapped).toBeGreaterThanOrEqual(0);
  });

  it("has longer strides when faster, between the configured ends", () => {
    expect(strideAt(0)).toBeCloseTo(walk.strideMinM);
    expect(strideAt(TOP_SPEED)).toBeCloseTo(walk.strideMaxM);
    // Faster than walking is running: the stride grows on to the running stride.
    expect(strideAt(TOP_SPEED * 3)).toBeCloseTo(CHARACTER.pose.run.strideMaxM);
    expect(strideAt(TOP_SPEED / 2)).toBeGreaterThan(strideAt(TOP_SPEED / 4));
  });

  it("swings the thigh by the angle that carries a straight leg half a stride in half a cycle", () => {
    const stride = walk.strideMaxM;
    expect(2 * LEG_M * Math.sin(thighAmplitude(stride))).toBeCloseTo(stride / 2);
  });

  it.each([1, TOP_SPEED / 2, TOP_SPEED])(
    "at %f m/s the planted foot stays put on the ground (within a few centimetres)",
    (speed) => {
      const stride = strideAt(speed);
      const perCycle = 64;
      // Foot positions on the ground over two cycles: the hips advance by the distance walked.
      const feet: { left: number; right: number; leftPlanted: boolean; rightPlanted: boolean }[] =
        [];
      for (let i = 0; i < perCycle * 2; i += 1) {
        const turns = i / perCycle;
        const phase = (turns % 1) * FULL_TURN;
        const pose = poseAt(walking(phase, { speedMps: speed }));
        const travelled = turns * stride;
        feet.push({
          left: travelled + legForward(pose.thighL.x, pose.shinL.x),
          right: travelled + legForward(pose.thighR.x, pose.shinR.x),
          // A foot is planted while its leg swings back (the cosine of its phase is negative).
          leftPlanted: Math.cos(phase) < 0,
          rightPlanted: Math.cos(phase + Math.PI) < 0,
        });
      }
      // Longest slide of one planted foot over one uninterrupted stance.
      const worstSlide = (side: "left" | "right"): number => {
        let worst = 0;
        let run: number[] = [];
        const flush = () => {
          if (run.length > 1) worst = Math.max(worst, Math.max(...run) - Math.min(...run));
          run = [];
        };
        for (const foot of feet) {
          if (side === "left" ? foot.leftPlanted : foot.rightPlanted) run.push(foot[side]);
          else flush();
        }
        flush();
        return worst;
      };
      // The swing is a touch smaller than the exact angle on purpose (less hip bob).
      expect(worstSlide("left")).toBeLessThan(stride * 0.15);
      expect(worstSlide("right")).toBeLessThan(stride * 0.15);
    },
  );
});

describe("blend between idle and walk", () => {
  it("is the idle pose at 0 and the walk pose at 1", () => {
    const base = { walkPhase: 1.1, speedMps: 3, timeS: 1.4 };
    expectSamePose(
      poseAt(params({ ...base, walkBlend: 0 })),
      poseAt(params({ ...base, walkBlend: 0, walkPhase: 4, speedMps: 0 })),
    );
    const walkOnly = poseAt(params({ ...base, walkBlend: 1 }));
    expect(walkOnly.thighL.x).toBeCloseTo(
      -thighAmplitude(strideAt(3)) * walk.amplitudeScale * Math.sin(1.1),
    );
  });

  it("is a straight mix of the two in between (joint by joint)", () => {
    const base = { walkPhase: 1.1, speedMps: 3, timeS: 1.4 };
    const idlePose = poseAt(params({ ...base, walkBlend: 0 }));
    const walkPose = poseAt(params({ ...base, walkBlend: 1 }));
    const half = poseAt(params({ ...base, walkBlend: 0.5 }));
    for (const name of ["torso", "head", "upperArmL", "forearmR", "coatTail"] as const) {
      expect(half[name].x).toBeCloseTo((idlePose[name].x + walkPose[name].x) / 2, 9);
    }
  });

  it("clamps a blend outside 0..1", () => {
    const base = { walkPhase: 2, speedMps: 3 };
    expectSamePose(
      poseAt(params({ ...base, walkBlend: 7 })),
      poseAt(params({ ...base, walkBlend: 1 })),
    );
    expectSamePose(
      poseAt(params({ ...base, walkBlend: -3 })),
      poseAt(params({ ...base, walkBlend: 0 })),
    );
  });
});

describe("reduced motion", () => {
  it("freezes the idle sway completely", () => {
    const a = poseAt(params({ reducedMotion: true, timeS: 0 }));
    const b = poseAt(params({ reducedMotion: true, timeS: 1.37 }));
    const c = poseAt(params({ reducedMotion: true, timeS: 4.9 }));
    expectSamePose(a, b);
    expectSamePose(b, c);
    expect(a.hipsOffset.x).toBe(0);
    expect(a.torso.x).toBe(0);
    expect(a.head.y).toBe(0);
  });

  it("walks with only a small limb swing: no twist, no lean, no tail flap", () => {
    const calm = poseAt(walking(Math.PI / 2, { reducedMotion: true, speedMps: TOP_SPEED }));
    const normal = poseAt(walking(Math.PI / 2, { speedMps: TOP_SPEED }));
    expect(calm.hips.y).toBe(0);
    expect(calm.torso.y).toBe(0);
    expect(calm.torso.x).toBe(0);
    expect(calm.coatTail.x).toBe(0);
    expect(Math.abs(calm.thighL.x)).toBeCloseTo(Math.abs(normal.thighL.x) * reduced.limbScale, 9);
    expect(Math.abs(calm.upperArmL.x)).toBeCloseTo(
      Math.abs(normal.upperArmL.x) * reduced.limbScale,
      9,
    );
  });
});

describe("the close-door gesture", () => {
  const closeDoor = (progress: number, overrides: Partial<PoseParams> = {}) =>
    poseAt(params({ gesture: "closeDoor", gestureProgress: progress, ...overrides }));
  const config = gestures.closeDoor;

  it("starts and ends in the idle pose", () => {
    const rest = poseAt(params());
    expectSamePose(closeDoor(0), rest);
    expectSamePose(closeDoor(1), rest);
    expectSamePose(closeDoor(5), rest);
  });

  it("reaches forwards with the right arm, leans in and lunges while it pushes", () => {
    const rest = poseAt(params());
    const push = closeDoor(config.pushAt);
    expect(push.upperArmR.x).toBeLessThan(rest.upperArmR.x - degToRad(config.armReachDeg) / 2);
    expect(push.torso.x).toBeGreaterThan(rest.torso.x + degToRad(config.leanDeg) / 2);
    expect(push.thighL.x).toBeLessThan(0);
    expect(push.thighR.x).toBeGreaterThan(0);
    // The lunge still keeps the lower foot on the ground.
    expect(push.hipsOffset.y).toBeLessThan(0);
  });

  it("raises the arm, pushes, and lowers it again: the envelope rises then falls", () => {
    const raised = [0, 0.1, 0.2, 0.3, 0.5, 0.7, 0.8, 0.9, 1].map(closeDoorRaised);
    expect(raised[0]).toBe(0);
    expect(raised[3]).toBeCloseTo(1);
    expect(raised[4]).toBeCloseTo(1);
    expect(raised[8]).toBeCloseTo(0);
    for (let i = 1; i <= 3; i += 1) expect(raised[i] ?? 0).toBeGreaterThan(raised[i - 1] ?? 0);
    for (let i = 6; i <= 8; i += 1) expect(raised[i] ?? 0).toBeLessThan(raised[i - 1] ?? 0);
    expect(closeDoorPush(config.raiseUntil)).toBeCloseTo(0);
    expect(closeDoorPush(config.releaseFrom)).toBeCloseTo(0, 9);
    expect(closeDoorPush((config.raiseUntil + config.releaseFrom) / 2)).toBeCloseTo(1);
  });

  it("is part of the pose also under reduced motion (shortened by its caller, not skipped here)", () => {
    const calm = closeDoor(0.5, { reducedMotion: true });
    expect(calm.upperArmR.x).toBeLessThan(0);
  });

  it("is ignored without a gesture, whatever the progress", () => {
    expectSamePose(poseAt(params({ gesture: null, gestureProgress: 0.5 })), poseAt(params()));
  });
});

describe("postures (stage 11)", () => {
  const seated = (posture: "sit" | "swing" | "crouch", postureBlend = 1) =>
    poseAt({ ...createPoseParams(), posture, postureBlend });

  it("sitting folds the legs and lowers the hips to knee height", () => {
    const pose = seated("sit");
    expect(pose.thighL.x).toBeLessThan(-1.4);
    expect(pose.shinL.x).toBeGreaterThan(1.4);
    expect(pose.hipsOffset.y).toBeCloseTo(-ADVENTURER_LEG.thighM, 1);
  });

  it("on a swing the hands go up to the chains", () => {
    expect(seated("swing").upperArmL.x).toBeLessThan(seated("sit").upperArmL.x);
  });

  it("crouching leans in and sinks lower than sitting", () => {
    const crouch = seated("crouch");
    expect(crouch.torso.x).toBeGreaterThan(0.3);
    expect(crouch.hipsOffset.y).toBeLessThan(seated("sit").hipsOffset.y);
  });

  it("blends from the standing pose (0 = standing)", () => {
    const standing = poseAt(createPoseParams());
    expect(seated("sit", 0).thighL.x).toBeCloseTo(standing.thighL.x);
    const half = seated("sit", 0.5).thighL.x;
    expect(half).toBeLessThan(standing.thighL.x);
    expect(half).toBeGreaterThan(seated("sit").thighL.x);
  });
});

describe("apparatus postures (stage 12C)", () => {
  const posed = (posture: "sit" | "swing") =>
    poseAt({ ...createPoseParams(), posture, postureBlend: 1 });
  const held = (
    posture: "seesaw" | "climb" | "hang" | "slide",
    postureBlend = 1,
    overrides: Partial<PoseParams> = {},
  ) => poseAt({ ...createPoseParams(), posture, postureBlend, ...overrides });

  it("on a seesaw the hands hold the handle, lower than on a swing", () => {
    expect(held("seesaw").upperArmL.x).toBeLessThan(held("seesaw", 0).upperArmL.x);
    expect(held("seesaw").upperArmL.x).toBeGreaterThan(posed("swing").upperArmL.x);
    // The knees come up higher than on a bench, and the legs open round the plank.
    expect(held("seesaw").thighL.x).toBeLessThan(posed("sit").thighL.x);
    expect(held("seesaw").thighL.z).toBeGreaterThan(0);
    expect(held("seesaw").thighR.z).toBeLessThan(0);
  });

  it("goes straight from one posture to the next without a jump (the ladder to the bars)", () => {
    const params = { ...createPoseParams(), postureBlend: 1 };
    const climb = poseAt({ ...params, posture: "climb" });
    const hang = poseAt({ ...params, posture: "hang" });
    const start = poseAt({ ...params, posture: "hang", fromPosture: "climb", postureCrossfade: 0 });
    const half = poseAt({
      ...params,
      posture: "hang",
      fromPosture: "climb",
      postureCrossfade: 0.5,
    });
    expect(start.thighL.x).toBeCloseTo(climb.thighL.x, 9);
    expect(start.upperArmL.x).toBeCloseTo(climb.upperArmL.x, 9);
    expect(half.thighL.x).toBeCloseTo((climb.thighL.x + hang.thighL.x) / 2, 9);
    // Both float: the hips keep their height throughout.
    expect(half.hipsOffset.y).toBeCloseTo(0, 9);
  });

  it("hanging puts the arms nearly straight up and keeps the hips at standing height", () => {
    const hang = held("hang");
    expect(hang.upperArmL.x).toBeLessThan(-Math.PI * 0.9);
    expect(hang.upperArmR.x).toBeLessThan(-Math.PI * 0.9);
    // The feet are off the ground: the hips do not sink to meet it.
    expect(hang.hipsOffset.y).toBeCloseTo(0, 9);
    // The legs dangle, nearly straight.
    expect(Math.abs(hang.thighL.x)).toBeLessThan(0.4);
  });

  it("the hands change over while hanging and climbing, and stay still under reduced motion", () => {
    for (const posture of ["hang", "climb"] as const) {
      const a = held(posture, 1, { timeS: 0.1 });
      const b = held(posture, 1, { timeS: 0.1 + Math.PI / CHARACTER.pose.postures[posture].speed });
      expect(a.upperArmL.x, posture).not.toBeCloseTo(b.upperArmL.x, 3);
      // Opposite arms swing opposite ways.
      expect(a.upperArmL.x - b.upperArmL.x, posture).toBeCloseTo(
        -(a.upperArmR.x - b.upperArmR.x),
        9,
      );
      const calm1 = held(posture, 1, { timeS: 0.1, reducedMotion: true });
      const calm2 = held(posture, 1, { timeS: 1.7, reducedMotion: true });
      expect(calm1.upperArmL.x).toBeCloseTo(calm2.upperArmL.x, 9);
    }
  });

  it("climbing reaches up with bent knees; sliding sits with the legs straight out", () => {
    const climb = held("climb");
    expect(climb.upperArmL.x + climb.upperArmR.x).toBeLessThan(-Math.PI);
    expect(climb.shinL.x).toBeGreaterThan(1);
    const slide = held("slide");
    expect(slide.thighL.x).toBeCloseTo(slide.thighR.x, 9);
    expect(slide.thighL.x).toBeLessThan(-1.3);
    expect(slide.shinL.x).toBeLessThan(0.2);
    expect(slide.torso.x).toBeLessThan(0);
  });

  it("blends from the standing pose into each of them", () => {
    const standing = poseAt(createPoseParams());
    for (const posture of ["climb", "hang", "slide"] as const) {
      expect(held(posture, 0).upperArmL.x, posture).toBeCloseTo(standing.upperArmL.x, 9);
      const half = held(posture, 0.5).upperArmL.x;
      expect(half, posture).toBeLessThan(standing.upperArmL.x);
      expect(half, posture).toBeGreaterThan(held(posture, 1).upperArmL.x);
    }
  });

  it("a sitter on a chute has its hips just over the soles' level", () => {
    expect(slideHipHeightM()).toBeGreaterThan(0);
    expect(slideHipHeightM()).toBeLessThan(SIT_HIP_HEIGHT_M);
  });
});

describe("running (docs/adr/0019)", () => {
  const walkTop = CHARACTER.motion.maxSpeedMps;
  const runTop = CHARACTER.motion.run.speedMps;

  it("blends from walking at the top walking speed to running at the running speed", () => {
    expect(runBlend(walkTop)).toBe(0);
    expect(runBlend((walkTop + runTop) / 2)).toBeCloseTo(0.5, 9);
    expect(runBlend(runTop * 2)).toBe(1);
  });

  it("takes longer strides, bends the knees more and leans further when running", () => {
    expect(strideAt(runTop)).toBeCloseTo(CHARACTER.pose.run.strideMaxM, 9);
    const walk = poseAt({ ...createPoseParams(), walkBlend: 1, speedMps: walkTop, walkPhase: 0 });
    const runPose = poseAt({ ...createPoseParams(), walkBlend: 1, speedMps: runTop, walkPhase: 0 });
    expect(runPose.shinL.x).toBeGreaterThan(walk.shinL.x);
    expect(runPose.torso.x).toBeGreaterThan(walk.torso.x);
  });
});
