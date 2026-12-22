import { Object3D, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import {
  BACK_DEPTH_MODEL_M,
  BENCH_PAD_TOP_M,
  GYM_PLATFORM,
  GYM_NAMES,
  GYM_STATIONS,
  PULLUP,
  PULLUP_BAR,
  SITUP,
  SITUP_DECLINE_RAD,
  STATION_IDS,
  situpSurfaceY,
  stationById,
  type Station,
} from "@/config/gym";
import { itemPoint } from "@/config/park";
import { SEATING } from "@/config/squareLife";
import { SPAWN_POINT } from "@/config/world";
import { degToRad } from "@/lib/geometry";
import { getWorldGrid } from "@/three/navigation/worldGrid";

import {
  createPlayerSim,
  leaveApparatus,
  placePlayer,
  requestMove,
  type PlayerSim,
} from "../../character/playerSim";
import type { AdventurerRig } from "../../character/rig";
import { stepFollower } from "../../movement/follower";
import { createSquareLife, standUp, stepActivity, visit, type SquareLife } from "../squareLife";
import { createDummy, hands } from "./dummy";
import { stationHands } from "./hands";
import { moveStationParts, partRest } from "./parts";
import { POSTURE_OF_STATION } from "./place";
import { exerciseRep } from "./rep";

const DT = 1 / 30;
const SCALE = CHARACTER.scale;
/** How far a hand may drift from the bar over a repetition (the plan's tolerance: 2 cm). */
const HAND_TOLERANCE_M = 0.02;
/** How far a hand may be from a moving part it holds (stage 16D: 3 cm). */
const GRIP_TOLERANCE_M = 0.03;
/** A sole may press this far into the gym's rubber floor (its give), never further. */
const FLOOR_GIVE_M = 0.02;
/** Samples across one repetition. */
const SAMPLES = 41;

function station(id: string): Station {
  const found = stationById(id);
  if (!found) throw new Error(`no station ${id}`);
  return found;
}

describe("the repetition (exerciseRep)", () => {
  const PERIOD = station(STATION_IDS.pullup).repPeriodS;
  const swept = Array.from({ length: SAMPLES * 4 }, (_, i) =>
    exerciseRep((i / SAMPLES) * PERIOD, station(STATION_IDS.pullup), false),
  );

  it("stays between 0 and 1, starts at the bottom and reaches the top", () => {
    for (const { amount } of swept) {
      expect(amount).toBeGreaterThanOrEqual(0);
      expect(amount).toBeLessThanOrEqual(1);
    }
    expect(swept[0]?.amount).toBe(0);
    expect(Math.max(...swept.map((rep) => rep.amount))).toBeCloseTo(1, 9);
  });

  it("is periodic: a period later it is the same", () => {
    for (const stationData of GYM_STATIONS) {
      for (const t of [0.17, 0.6, 1.3, 1.9]) {
        const now = exerciseRep(t, stationData, false).amount;
        const later = exerciseRep(t + stationData.repPeriodS, stationData, false).amount;
        expect(later, stationData.id).toBeCloseTo(now, 9);
      }
    }
  });

  it("holds a moment at each end and moves smoothly in between", () => {
    const step = PERIOD / 400;
    let biggest = 0;
    for (let t = step; t < PERIOD * 2; t += step) {
      const jump = Math.abs(
        exerciseRep(t, station(STATION_IDS.pullup), false).amount -
          exerciseRep(t - step, station(STATION_IDS.pullup), false).amount,
      );
      biggest = Math.max(biggest, jump);
    }
    // No jump: a smooth curve rises by at most a few percent in a four-hundredth of the period.
    expect(biggest).toBeLessThan(0.04);
    expect(exerciseRep(0.02, station(STATION_IDS.pullup), false).amount).toBe(0);
    expect(exerciseRep(PERIOD / 2 + 0.02, station(STATION_IDS.pullup), false).amount).toBe(1);
  });

  it("counts a repetition when it reaches its top", () => {
    const pullup = station(STATION_IDS.pullup);
    expect(exerciseRep(0.1, pullup, false).count).toBe(0);
    expect(exerciseRep(PERIOD * 0.6, pullup, false).count).toBe(1);
    expect(exerciseRep(PERIOD * 1.2, pullup, false).count).toBe(1);
    expect(exerciseRep(PERIOD * 1.6, pullup, false).count).toBe(2);
  });

  it("is zero under reduced motion and before the body has settled", () => {
    for (const stationData of GYM_STATIONS) {
      expect(exerciseRep(5, stationData, true)).toEqual({ amount: 0, count: 0 });
      expect(exerciseRep(-1, stationData, false)).toEqual({ amount: 0, count: 0 });
    }
  });

  it("writes into the state it is given", () => {
    const out = { amount: 9, count: 9 };
    const result = exerciseRep(0.8, station(STATION_IDS.pullup), false, out);
    expect(result).toBe(out);
    expect(out.amount).toBeLessThanOrEqual(1);
  });

  it("takes each exercise's own period: about 2.2, 2.4 and 2 seconds", () => {
    expect(station(STATION_IDS.pullup).repPeriodS).toBeCloseTo(2.2, 6);
    expect(station(STATION_IDS.benchPress).repPeriodS).toBeCloseTo(2.4, 6);
    expect(station(STATION_IDS.situp).repPeriodS).toBeCloseTo(2, 6);
  });
});

/** The lowest points of the soles (the corners of the foot's underside) in the world. */
function soles(rig: AdventurerRig): Vector3[] {
  const FOOT_HALF_WIDTH = 0.075;
  const ANKLE = 0.09;
  const HEEL = -0.085;
  const TOE = 0.205;
  return [rig.footL, rig.footR].flatMap((foot) =>
    [-FOOT_HALF_WIDTH, FOOT_HALF_WIDTH].flatMap((x) =>
      [HEEL, TOE].map((z) => foot.localToWorld(new Vector3(x, -ANKLE, z))),
    ),
  );
}

/** A world point in an item's own frame. */
function toItem(item: { at: { x: number; z: number }; yawDeg: number }, point: Vector3) {
  const yaw = degToRad(item.yawDeg);
  const dx = point.x - item.at.x;
  const dz = point.z - item.at.z;
  return {
    x: dx * Math.cos(yaw) - dz * Math.sin(yaw),
    y: point.y,
    z: dx * Math.sin(yaw) + dz * Math.cos(yaw),
  };
}

/** The amounts a body goes through in one repetition, sampled. */
function repAmounts(stationData: Station): number[] {
  return Array.from(
    { length: SAMPLES },
    (_, i) => exerciseRep((i / SAMPLES) * stationData.repPeriodS, stationData, false).amount,
  );
}

describe("the pull-up against the real skeleton", () => {
  const dummy = createDummy();
  const pullup = station(STATION_IDS.pullup);
  const bar = itemPoint(PULLUP.item, { x: 0, y: PULLUP_BAR.y, z: PULLUP_BAR.z });

  it("keeps the hands on the bar (within 2 cm) all through a repetition", () => {
    for (const amount of repAmounts(pullup)) {
      dummy.pose(pullup, amount);
      for (const hand of hands(dummy.rig)) {
        expect(Math.abs(hand.y - bar.y), `rep ${amount}`).toBeLessThanOrEqual(HAND_TOLERANCE_M);
        expect(Math.abs(hand.z - bar.z), `rep ${amount}`).toBeLessThanOrEqual(HAND_TOLERANCE_M);
      }
    }
  });

  it("hangs with the soles above the ground and rises by pulling", () => {
    let lowestSole = Infinity;
    const heads: number[] = [];
    for (const amount of [0, 0.5, 1]) {
      dummy.pose(pullup, amount);
      lowestSole = Math.min(lowestSole, ...soles(dummy.rig).map((sole) => sole.y));
      heads.push(dummy.rig.head.getWorldPosition(new Vector3()).y);
    }
    expect(lowestSole).toBeGreaterThanOrEqual(PULLUP.hangClearanceM - HAND_TOLERANCE_M);
    expect(heads[1]).toBeGreaterThan(heads[0] ?? Infinity);
    expect(heads[2]).toBeGreaterThan(heads[1] ?? Infinity);
    // At the top the chin is over the bar: the head's joint is above it.
    expect(heads[2]).toBeGreaterThan(bar.y);
  });

  it("hangs from the bar's middle, facing the camera", () => {
    dummy.pose(pullup, 0);
    expect(dummy.holder.position.x).toBeCloseTo(PULLUP.item.at.x, 6);
    expect(dummy.sim.follower.yaw).toBeCloseTo(0, 6);
  });
});

describe("the bench press against the real skeleton", () => {
  const dummy = createDummy();
  const bench = station(STATION_IDS.benchPress);

  it("lies on its back with the hips on the pad and the head towards the rack", () => {
    dummy.pose(bench, 0);
    const hips = dummy.rig.hips.getWorldPosition(new Vector3());
    const head = dummy.rig.head.getWorldPosition(new Vector3());
    expect(hips.y).toBeCloseTo(BENCH_PAD_TOP_M + BACK_DEPTH_MODEL_M * SCALE, 2);
    expect(hips.x).toBeCloseTo(bench.item.at.x, 2);
    // Head and hips are level, the head to the west (yaw 90 puts the feet in the east).
    expect(Math.abs(head.y - hips.y)).toBeLessThan(0.05);
    expect(head.x).toBeLessThan(hips.x - 0.5);
    // The face looks up.
    const face = new Vector3(0, 0, 1).applyQuaternion(
      dummy.rig.torso.getWorldQuaternion(new Quaternion()),
    );
    expect(face.y).toBeGreaterThan(0.99);
  });

  it("brings the barbell down to the chest and back up", () => {
    const pivots = new Map([[GYM_NAMES.barbell, new Object3D()]]);
    const lows: number[] = [];
    for (const amount of repAmounts(bench)) {
      moveStationParts(bench, pivots, amount, SEATING.sitDownS);
      lows.push(pivots.get(GYM_NAMES.barbell)?.position.y ?? NaN);
    }
    expect(Math.max(...lows) - Math.min(...lows)).toBeGreaterThan(0.1);
  });

  it("lets the shins hang off the bench and never puts the soles under the ground", () => {
    for (const amount of repAmounts(bench)) {
      dummy.pose(bench, amount);
      const lowest = Math.min(...soles(dummy.rig).map((sole) => sole.y));
      expect(lowest, `rep ${amount}`).toBeGreaterThanOrEqual(GYM_PLATFORM.lift - FLOOR_GIVE_M);
      expect(lowest, `rep ${amount}`).toBeLessThan(0.1);
    }
  });
});

/** The distance from a point to the line through `on` along the station item's x (a bar's axis). */
function offBar(stationData: Station, on: Vector3, point: Vector3): number {
  const yaw = degToRad(stationData.item.yawDeg);
  const along = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const offset = point.clone().sub(on);
  return offset.sub(along.multiplyScalar(offset.dot(along))).length();
}

const WITH_PARTS = GYM_STATIONS.filter((stationData) => stationData.moving.length > 0);

describe("the stations' moving parts against the real skeleton (stage 16D)", () => {
  const dummy = createDummy();

  it.each(WITH_PARTS.map((stationData) => stationData.id))(
    "%s: keeps the hands on its parts (within 3 cm) all through a repetition",
    (id) => {
      const stationData = station(id);
      const pivots = new Map(stationData.moving.map((part) => [part.name, new Object3D()]));
      for (const amount of [0, ...repAmounts(stationData), 1]) {
        dummy.pose(stationData, amount);
        moveStationParts(stationData, pivots, amount, SEATING.sitDownS);
        const [left, right] = hands(dummy.rig);
        const middle = left
          .clone()
          .add(right)
          .multiplyScalar(1 / 2);
        for (const part of stationData.moving) {
          const at = pivots.get(part.name)?.position ?? new Vector3(Infinity, 0, 0);
          const label = `${part.name} rep ${amount}`;
          if (part.motion.kind === "hands" && part.motion.hand !== "both") {
            const hand = part.motion.hand === "left" ? left : right;
            expect(hand.distanceTo(at), label).toBeLessThanOrEqual(GRIP_TOLERANCE_M);
          } else {
            // A bar: the hands on its axis, the bar centred between them.
            expect(offBar(stationData, at, left), label).toBeLessThanOrEqual(GRIP_TOLERANCE_M);
            expect(offBar(stationData, at, right), label).toBeLessThanOrEqual(GRIP_TOLERANCE_M);
            expect(middle.distanceTo(at), label).toBeLessThanOrEqual(GRIP_TOLERANCE_M);
          }
        }
      }
    },
  );

  it.each(WITH_PARTS.map((stationData) => stationData.id))(
    "%s: its parts rest where they lie until the body has settled, then are taken from there",
    (id) => {
      const stationData = station(id);
      const pivots = new Map(stationData.moving.map((part) => [part.name, new Object3D()]));
      moveStationParts(stationData, pivots, 1, 0);
      for (const part of stationData.moving) {
        const rest = partRest(stationData, part, new Vector3());
        expect(pivots.get(part.name)?.position.distanceTo(rest), part.name).toBeCloseTo(0, 9);
      }
      const settled = new Map(stationData.moving.map((part) => [part.name, new Object3D()]));
      moveStationParts(stationData, settled, 0, SEATING.sitDownS);
      moveStationParts(stationData, pivots, 0, SEATING.sitDownS / 2);
      for (const part of stationData.moving) {
        const rest = partRest(stationData, part, new Vector3());
        const start = settled.get(part.name)?.position ?? rest;
        const halfway = pivots.get(part.name)?.position ?? rest;
        // Half way through settling it is half way from where it lay to the hands.
        expect(halfway.distanceTo(rest.clone().lerp(start, 1 / 2)), part.name).toBeCloseTo(0, 6);
      }
    },
  );

  it.each(GYM_STATIONS.map((stationData) => stationData.id))(
    "%s: never puts the soles under the floor",
    (id) => {
      const stationData = station(id);
      for (const amount of repAmounts(stationData)) {
        dummy.pose(stationData, amount);
        const lowest = Math.min(...soles(dummy.rig).map((sole) => sole.y));
        expect(lowest, `rep ${amount}`).toBeGreaterThanOrEqual(GYM_PLATFORM.lift - FLOOR_GIVE_M);
      }
    },
  );
});

describe("the sit-up against the real skeleton", () => {
  const dummy = createDummy();
  const situp = station(STATION_IDS.situp);

  it("lies on the pad's slope with the hips a back's depth over it", () => {
    dummy.pose(situp, 0);
    const hips = toItem(SITUP.item, dummy.rig.hips.getWorldPosition(new Vector3()));
    const along = (hips.y - situpSurfaceY(hips.z)) * Math.cos(SITUP_DECLINE_RAD);
    expect(along).toBeCloseTo(BACK_DEPTH_MODEL_M * SCALE, 2);
    // Off the pad along its normal, which leans towards the head by the slope.
    expect(hips.z).toBeCloseTo(-Math.sin(SITUP_DECLINE_RAD) * BACK_DEPTH_MODEL_M * SCALE, 2);
  });

  it("curls the torso up by about 70 degrees over a repetition and back", () => {
    const up = new Vector3(0, 1, 0);
    dummy.pose(situp, 0);
    const flat = up.clone().applyQuaternion(dummy.rig.torso.getWorldQuaternion(new Quaternion()));
    const headDown = dummy.rig.head.getWorldPosition(new Vector3()).y;
    dummy.pose(situp, 1);
    const curled = up.clone().applyQuaternion(dummy.rig.torso.getWorldQuaternion(new Quaternion()));
    const headUp = dummy.rig.head.getWorldPosition(new Vector3()).y;
    const curl = (flat.angleTo(curled) * 180) / Math.PI;
    expect(curl).toBeCloseTo(CHARACTER.pose.postures.situp.torsoDeg.peak, 0);
    expect(headUp - headDown).toBeGreaterThan(0.5);
    dummy.pose(situp, 0);
    expect(dummy.rig.head.getWorldPosition(new Vector3()).y).toBeCloseTo(headDown, 6);
  });

  it("keeps the feet on the pad (not in it, not far over it) all through a repetition", () => {
    for (const amount of repAmounts(situp)) {
      dummy.pose(situp, amount);
      for (const sole of soles(dummy.rig)) {
        const local = toItem(SITUP.item, sole);
        const over = (local.y - situpSurfaceY(local.z)) * Math.cos(SITUP_DECLINE_RAD);
        expect(over, `rep ${amount}`).toBeGreaterThanOrEqual(-0.03);
        expect(over, `rep ${amount}`).toBeLessThan(0.12);
      }
    }
  });
});

describe("taking and leaving a station (docs/adr/0019, 12D)", () => {
  /** Puts the character a few metres short of the station and walks it there. */
  function arriveAt(stationId: string, reduced = false) {
    const life = createSquareLife();
    const sim = createPlayerSim(SPAWN_POINT, 0);
    const target = station(stationId);
    placePlayer(sim, { x: target.approach.x, z: target.approach.z + 3 }, 0);
    expect(visit(sim, life, { kind: "station", stationId }, getWorldGrid(), reduced)).toBe(true);
    const parts = new Map(target.moving.map((part) => [part.name, new Object3D()]));
    for (const [name, pivot] of parts) life.pivots.set(name, pivot);
    walkUntilThere(sim, life, reduced);
    return { sim, life, target, parts };
  }

  function walkUntilThere(sim: PlayerSim, life: SquareLife, reduced: boolean): void {
    for (let t = 0; t < 30; t += DT) {
      stepActivity(sim, life, DT, reduced);
      if (sim.activity.kind !== "heading") return;
      stepFollower(sim.follower, DT);
    }
  }

  it.each(GYM_STATIONS.map((item) => item.id))(
    "%s: walks there and takes it, lifted onto the equipment",
    (id) => {
      const { sim, target } = arriveAt(id);
      expect(sim.activity).toMatchObject({
        kind: "exercising",
        stationId: id,
        posture: POSTURE_OF_STATION[target.kind],
      });
      expect(sim.mount).not.toBeNull();
      // The camera follows the middle of the equipment.
      expect(sim.follower.x).toBeCloseTo(target.ground.x, 6);
      expect(sim.follower.z).toBeCloseTo(target.ground.z, 6);
    },
  );

  it.each(GYM_STATIONS.map((item) => item.id))(
    "%s: repeats until it stands up, counting repetitions",
    (id) => {
      const { sim, life, target } = arriveAt(id);
      const amounts: number[] = [];
      for (let t = 0; t < target.repPeriodS * 3 + SEATING.sitDownS; t += DT) {
        stepActivity(sim, life, DT, false);
        if (sim.activity.kind !== "exercising") throw new Error("it stopped by itself");
        amounts.push(sim.activity.rep.amount);
      }
      expect(Math.max(...amounts)).toBeCloseTo(1, 1);
      expect(Math.min(...amounts)).toBe(0);
      if (sim.activity.kind !== "exercising") throw new Error("not exercising");
      expect(sim.activity.rep.count).toBeGreaterThanOrEqual(2);
    },
  );

  it("does not repeat before it has settled onto the station", () => {
    const { sim, life } = arriveAt(STATION_IDS.pullup);
    for (let t = 0; t < SEATING.sitDownS - DT; t += DT) {
      stepActivity(sim, life, DT, false);
      if (sim.activity.kind !== "exercising") throw new Error("not exercising");
      expect(sim.activity.rep.amount).toBe(0);
    }
  });

  it("slides onto the station over `sitDownS`: from the approach to the body's place", () => {
    const { sim, life, target } = arriveAt(STATION_IDS.benchPress);
    expect(sim.mount?.position.y).toBeLessThan(0.2);
    for (let t = 0; t < SEATING.sitDownS + DT; t += DT) stepActivity(sim, life, DT, false);
    expect(sim.mount?.position.y).toBeGreaterThan(BENCH_PAD_TOP_M);
    // Settled: the body no longer depends on where it stood.
    expect(Math.abs((sim.mount?.position.x ?? 0) - target.ground.x)).toBeLessThan(2);
  });

  it("stands up where it stood before: Kalk (standUp) puts it back and lets go of its parts", () => {
    for (const { id } of GYM_STATIONS) {
      const { sim, life, parts } = arriveAt(id);
      const { from } = sim.activity.kind === "exercising" ? sim.activity : { from: null };
      expect(from, id).not.toBeNull();
      for (let t = 0; t < 1.5; t += DT) stepActivity(sim, life, DT, false);
      for (const pivot of parts.values()) expect(pivot.userData.occupied, id).toBe(true);
      standUp(sim, life, false);
      expect(sim.activity.kind).toBe("none");
      expect(sim.mount).toBeNull();
      expect(sim.follower.x).toBeCloseTo(from?.x ?? NaN, 6);
      expect(sim.follower.z).toBeCloseTo(from?.z ?? NaN, 6);
      for (const pivot of parts.values()) expect(pivot.userData.occupied, id).not.toBe(true);
    }
  });

  it("is ended by a new walk (a click or a key walk) and by a jump", () => {
    const walk = arriveAt(STATION_IDS.situp);
    requestMove(walk.sim, getWorldGrid(), {
      x: walk.target.approach.x,
      z: walk.target.approach.z + 2,
    });
    stepActivity(walk.sim, walk.life, DT, false);
    expect(walk.sim.activity.kind).toBe("none");
    expect(walk.sim.mount).toBeNull();

    const jump = arriveAt(STATION_IDS.pullup);
    placePlayer(jump.sim, { x: 0, z: 10 }, 0);
    stepActivity(jump.sim, jump.life, DT, false);
    expect(jump.sim.activity.kind).toBe("none");
  });

  it("is ended by visiting another station", () => {
    const { sim, life } = arriveAt(STATION_IDS.pullup);
    visit(sim, life, { kind: "station", stationId: STATION_IDS.situp }, getWorldGrid(), false);
    expect(sim.activity).toMatchObject({ kind: "heading" });
    expect(sim.mount).toBeNull();
  });

  it("goes on when its own station is chosen again", () => {
    const { sim, life } = arriveAt(STATION_IDS.squat);
    for (let t = 0; t < 1; t += DT) stepActivity(sim, life, DT, false);
    const { activity } = sim;
    const again = { kind: "station", stationId: STATION_IDS.squat } as const;
    expect(visit(sim, life, again, getWorldGrid(), false)).toBe(true);
    expect(sim.activity).toBe(activity);
    expect(sim.mount).not.toBeNull();
  });

  it("starts from the first repetition when reduced motion is turned off", () => {
    const { sim, life, target } = arriveAt(STATION_IDS.squat, true);
    for (let t = 0; t < target.repPeriodS * 1.5; t += DT) stepActivity(sim, life, DT, true);
    stepActivity(sim, life, DT, false);
    if (sim.activity.kind !== "exercising") throw new Error("not exercising");
    expect(sim.activity.rep.amount).toBeLessThan(0.05);
    expect(sim.activity.rep.count).toBe(0);
  });

  it("puts the hands of one station in the same place whatever station was measured before", () => {
    const measure = () => {
      const [left, right] = [new Vector3(), new Vector3()];
      stationHands(station(STATION_IDS.benchPress), 0, left, right);
      return [left, right];
    };
    const before = measure();
    stationHands(station(STATION_IDS.squat), 1, new Vector3(), new Vector3());
    expect(measure()).toEqual(before);
  });

  it("starts the walk to another tool from where it stood, not from inside the bench", () => {
    const { sim, life } = arriveAt(STATION_IDS.benchPress);
    if (sim.activity.kind !== "exercising") throw new Error("not exercising");
    const { from } = sim.activity;
    for (let t = 0; t < 1; t += DT) stepActivity(sim, life, DT, false);
    // The "Aletler" menu asks for a visit: the walk is planned from the place it stood.
    visit(sim, life, { kind: "station", stationId: STATION_IDS.situp }, getWorldGrid(), false);
    // A walk starts where the follower stands.
    expect(sim.follower.x).toBeCloseTo(from.x, 6);
    expect(sim.follower.z).toBeCloseTo(from.z, 6);
  });

  it("is left from where it stood for a walk from the bar's links (leaveApparatus)", () => {
    const { sim } = arriveAt(STATION_IDS.situp);
    if (sim.activity.kind !== "exercising") throw new Error("not exercising");
    const { from } = sim.activity;
    leaveApparatus(sim);
    expect(sim.follower.x).toBeCloseTo(from.x, 6);
    expect(sim.follower.z).toBeCloseTo(from.z, 6);
  });

  it("is placed at once under reduced motion and holds its first pose: no repetitions", () => {
    for (const target of GYM_STATIONS) {
      const { sim, life, parts } = arriveAt(target.id, true);
      expect(sim.activity.kind, target.id).toBe("exercising");
      expect(sim.mount, target.id).not.toBeNull();
      for (let t = 0; t < target.repPeriodS * 2; t += DT) {
        stepActivity(sim, life, DT, true);
        if (sim.activity.kind !== "exercising") throw new Error("it stopped by itself");
        expect(sim.activity.rep).toEqual({ amount: 0, count: 0 });
      }
      // Each part stays in the hands' first place.
      const start = new Map(target.moving.map((part) => [part.name, new Object3D()]));
      moveStationParts(target, start, 0, SEATING.sitDownS);
      for (const [name, pivot] of parts) {
        expect(
          pivot.position.distanceTo(start.get(name)?.position ?? new Vector3()),
          name,
        ).toBeCloseTo(0, 9);
      }
    }
  });

  it("lifts the barbell with the hands while it exercises", () => {
    const { sim, life, target, parts } = arriveAt(STATION_IDS.benchPress);
    const barbell = parts.get(GYM_NAMES.barbell);
    const part = target.moving[0];
    if (!barbell || !part) throw new Error("the bench press has a barbell");
    const rest = partRest(target, part, new Vector3());
    expect(barbell.position.distanceTo(rest)).toBeCloseTo(0, 6);
    const heights: number[] = [];
    for (let t = 0; t < 3 + SEATING.sitDownS; t += DT) {
      stepActivity(sim, life, DT, false);
      heights.push(barbell.position.y);
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
  });
});
