import { Object3D, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import {
  BACK_DEPTH_MODEL_M,
  BENCH_PAD_TOP_M,
  GYM_MODEL_FIT,
  GYM_PLATFORM,
  GYM_NAMES,
  GYM_STATIONS,
  GYM_TRANSITION,
  PULLUP,
  PULLUP_BAR,
  SITUP,
  SITUP_DECLINE_RAD,
  STATION_IDS,
  machineLocal,
  situpSurfaceY,
  stationById,
  type ModelPoint,
  type Station,
} from "@/config/gym";
import { SHIN_TO_ROLLER_M } from "@/config/gym/linkage";
import { itemPoint } from "@/config/park";
import { ARM_LENGTH_M } from "@/config/park/fit";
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
import {
  createSquareLife,
  leaveStation,
  standUp,
  stepActivity,
  visit,
  type SquareLife,
} from "../squareLife";
import { createDummy, hands } from "./dummy";
import { stationHands } from "./hands";
import type { ExerciseMoment } from "./body";
import { moveStationParts, partRest, partRestTurn, settleStationPart } from "./parts";
import { POSTURE_OF_STATION } from "./place";
import { exerciseRep } from "./rep";
import { planGettingOn, type GettingOn } from "./stage";

const DT = 1 / 30;
const SCALE = CHARACTER.scale;
/** How far a hand may drift from the bar over a repetition (the plan's tolerance: 2 cm). */
const HAND_TOLERANCE_M = 0.02;
/** How far a hand may be from a moving part it holds (stage 16D: 3 cm). */
const GRIP_TOLERANCE_M = 0.03;
/** A sole may press this far into the gym's rubber floor (its give), never further. */
const FLOOR_GIVE_M = 0.02;
/** The chest's front over the torso's joint, lying (drawn metres), and the arm's length. */
const CHEST_DEPTH_M = 0.17 * SCALE;
const ARM_M = (ARM_LENGTH_M.upper + ARM_LENGTH_M.fore) * SCALE;
/** A part never moves further than this in a frame while it is taken. */
const MAX_STEP_M = 0.12;
/** Nor does the body's root (under the soles: it swings up as the body lies down). */
const MAX_BODY_STEP_M = 0.15;
/** From the ankle: the sole under it, and the ball of the foot in front, which treads the pedal. */
const ANKLE_M = 0.09;
const PEDAL_AHEAD_M = 0.09;
const PEDAL_TOLERANCE_M = 0.06;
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

/** The way onto a station from its approach. */
const gettingOn = (stationData: Station): GettingOn =>
  planGettingOn(stationData, stationData.approach);

/** A moment of the repetitions. */
const repeating = (amount: number, cycle = 0): ExerciseMoment => ({
  stage: { kind: "repeat", t: 1 },
  amount,
  cycle,
});

/** Pivots for a station's moving parts, where they rest. */
function restingParts(stationData: Station): Map<string, Object3D> {
  return new Map(
    stationData.moving.map((part) => {
      const pivot = new Object3D();
      partRest(stationData, part, pivot.position);
      partRestTurn(stationData, part, pivot.quaternion);
      return [part.name, pivot];
    }),
  );
}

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
    const front = new Vector3(0, 0, 1).applyQuaternion(dummy.holder.quaternion);
    expect(front.z).toBeCloseTo(1, 6);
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

  it("brings the barbell all the way down to the chest and back up to straight arms", () => {
    const pivots = restingParts(bench);
    const overChest = (amount: number): number => {
      dummy.pose(bench, amount);
      moveStationParts(gettingOn(bench), pivots, repeating(amount));
      const bar = pivots.get(GYM_NAMES.barbell)?.position ?? new Vector3(NaN);
      return bar.y - dummy.rig.torso.getWorldPosition(new Vector3()).y - CHEST_DEPTH_M;
    };
    // At the bottom the bar is on the coat (a bar's thickness), at the top an arm's length over it.
    expect(overChest(1)).toBeGreaterThan(-0.01);
    expect(overChest(1)).toBeLessThan(0.08);
    expect(overChest(0)).toBeGreaterThan(0.5);
    const shoulder = dummy.rig.upperArmL.getWorldPosition(new Vector3());
    dummy.pose(bench, 0);
    expect(hands(dummy.rig)[0].distanceTo(shoulder)).toBeGreaterThan(0.95 * ARM_M);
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

/** The stations whose parts the hands hold (the others' parts are worn, pushed or trodden). */
const HELD = GYM_STATIONS.filter((stationData) =>
  stationData.moving.some(({ motion }) => motion.kind === "hands" || motion.kind === "translate"),
).filter(({ id }) => id !== STATION_IDS.legPress);
const WITH_PARTS = GYM_STATIONS.filter((stationData) => stationData.moving.length > 0);

describe("the stations' moving parts against the real skeleton (stage 16D)", () => {
  const dummy = createDummy();

  it.each(HELD.map((stationData) => stationData.id))(
    "%s: keeps the hands on its parts (within 3 cm) all through a repetition",
    (id) => {
      const stationData = station(id);
      const pivots = restingParts(stationData);
      const getting = gettingOn(stationData);
      for (const amount of [0, ...repAmounts(stationData), 1]) {
        dummy.pose(stationData, amount);
        moveStationParts(getting, pivots, repeating(amount));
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
    "%s: its parts rest where they lie until the character takes hold of them, then go from there",
    (id) => {
      const stationData = station(id);
      const getting = gettingOn(stationData);
      const pivots = restingParts(stationData);
      const resting = restingParts(stationData);
      const drift = (): number =>
        Math.max(
          ...stationData.moving.map(({ name }) =>
            (pivots.get(name)?.position ?? new Vector3(Infinity)).distanceTo(
              resting.get(name)?.position ?? new Vector3(),
            ),
          ),
        );
      for (const kind of ["walk", "sit", "settle"] as const) {
        moveStationParts(getting, pivots, { stage: { kind, t: 1 }, amount: 0, cycle: 0 });
        expect(drift(), kind).toBeCloseTo(0, 9);
      }
      // Taking hold: no jump from one frame to the next, and it ends where the repetition starts.
      const last = new Map([...pivots].map(([name, pivot]) => [name, pivot.position.clone()]));
      const frames = Math.round(getting.gripS / DT);
      for (let i = 0; i <= frames; i += 1) {
        const stage = { kind: i === frames ? "repeat" : "grip", t: i / frames } as const;
        moveStationParts(getting, pivots, { stage, amount: 0, cycle: 0 });
        for (const [name, pivot] of pivots) {
          const before = last.get(name);
          if (!before) continue;
          expect(pivot.position.distanceTo(before), `${name} ${i}`).toBeLessThan(MAX_STEP_M);
          before.copy(pivot.position);
        }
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

describe("the machines' moving parts and the body (stage 16D)", () => {
  const dummy = createDummy();
  const FIT = GYM_MODEL_FIT;

  /** A point of a machine (as baked) carried by its moving part to where it is now, in the world. */
  function carried(stationData: Station, pivot: Object3D, partIndex: number, at: ModelPoint) {
    const part = stationData.moving[partIndex];
    if (!part?.baked) throw new Error("not a part of a machine");
    const local = machineLocal(part.baked.machineId, at);
    const world = itemPoint(stationData.item, local);
    const rest = partRest(stationData, part, new Vector3());
    return new Vector3(world.x, local.y, world.z)
      .sub(rest)
      .applyQuaternion(pivot.quaternion)
      .add(pivot.position);
  }

  /** Poses the body and moves the parts through a repetition; calls `check` at each sample. */
  function through(id: string, check: (parts: Object3D[], amount: number) => void): Station {
    const stationData = station(id);
    const pivots = restingParts(stationData);
    const getting = gettingOn(stationData);
    for (const amount of [0, ...repAmounts(stationData), 1]) {
      dummy.pose(stationData, amount);
      moveStationParts(getting, pivots, repeating(amount));
      check([...pivots.values()], amount);
    }
    return stationData;
  }

  it("pec deck: both forearms stay behind their pads as the arms swing together", () => {
    const pec = station(STATION_IDS.pecDeck);
    const gaps: number[] = [];
    through(pec.id, (parts, amount) => {
      const [left] = parts;
      if (!left) throw new Error("no arm");
      const { padLeft, gripY, behindPadM } = FIT.pecDeck;
      const pad = carried(pec, left, 0, { ...padLeft, y: gripY });
      const [hand, other] = hands(dummy.rig);
      expect(
        Math.abs(hand.distanceTo(pad) - behindPadM * SCALE),
        `rep ${amount}`,
      ).toBeLessThanOrEqual(GRIP_TOLERANCE_M);
      gaps.push(hand.distanceTo(other));
    });
    // Wide open at the start, close together at the end.
    expect(gaps[0]).toBeGreaterThan(1);
    expect(gaps.at(-1)).toBeLessThan(0.75);
  });

  it("seated row: the hands stay on the handles, which come to the chest", () => {
    const row = station(STATION_IDS.seatedRow);
    const travel: Vector3[] = [];
    through(row.id, ([lever], amount) => {
      if (!lever) throw new Error("no lever");
      const handle = carried(row, lever, 0, FIT.seatedRow.gripLeft);
      expect(hands(dummy.rig)[0].distanceTo(handle), `rep ${amount}`).toBeLessThanOrEqual(
        GRIP_TOLERANCE_M,
      );
      travel.push(handle);
    });
    expect(travel[0]?.distanceTo(travel.at(-1) ?? new Vector3())).toBeGreaterThan(0.3);
  });

  it("leg press: the soles stay on the plate, and the sled goes with them", () => {
    const press = station(STATION_IDS.legPress);
    const travel: Vector3[] = [];
    through(press.id, ([sled], amount) => {
      if (!sled) throw new Error("no sled");
      const plate = carried(press, sled, 0, FIT.legPress.plate);
      // Along the plate's normal (down the body, which leans back by the recline).
      const normal = new Vector3(0, 0, 1).applyQuaternion(dummy.holder.quaternion);
      for (const sole of soles(dummy.rig)) {
        const gap = plate.clone().sub(sole).dot(normal) - FIT.legPress.plateHalfM * SCALE;
        expect(Math.abs(gap), `rep ${amount}`).toBeLessThanOrEqual(GRIP_TOLERANCE_M);
      }
      travel.push(plate);
    });
    expect(travel[0]?.distanceTo(travel.at(-1) ?? new Vector3())).toBeGreaterThan(0.35);
  });

  it.each([
    [STATION_IDS.legExtension, FIT.legExtension.roller],
    [STATION_IDS.legCurl, FIT.legCurl.roller],
  ] as const)("%s: the shins stay on the roller, never through it", (id, roller) => {
    const machine = station(id);
    const travel: Vector3[] = [];
    through(id, ([lever], amount) => {
      if (!lever) throw new Error("no lever");
      const axis = carried(machine, lever, 0, roller);
      const shin = dummy.rig.shinL.worldToLocal(axis.clone());
      // From the shin's own axis to the roller's, whatever the length down the shin.
      expect(Math.abs(Math.abs(shin.z) - SHIN_TO_ROLLER_M), `rep ${amount}`).toBeLessThanOrEqual(
        GRIP_TOLERANCE_M,
      );
      // In front of the shin when it is lifted, under the calf when it is pulled down.
      expect(Math.sign(shin.z)).toBe(id === STATION_IDS.legExtension ? 1 : -1);
      travel.push(axis);
    });
    expect(travel[0]?.distanceTo(travel.at(-1) ?? new Vector3())).toBeGreaterThan(0.3);
  });

  it("bike: the feet go round on the pedals", () => {
    const bike = station(STATION_IDS.bike);
    const pivots = restingParts(bike);
    const getting = gettingOn(bike);
    const crank = pivots.get(GYM_NAMES.bikeCrank);
    if (!crank) throw new Error("no crank");
    for (let i = 0; i < SAMPLES; i += 1) {
      const cycle = (i / SAMPLES) * Math.PI * 2;
      dummy.pose(bike, 0, cycle);
      moveStationParts(getting, pivots, repeating(0, cycle));
      const pedal = carried(bike, crank, 0, FIT.airBike.pedalLeft);
      const sole = dummy.rig.footL.localToWorld(new Vector3(0, -ANKLE_M, PEDAL_AHEAD_M));
      expect(Math.abs(sole.y - pedal.y), `cycle ${cycle}`).toBeLessThan(PEDAL_TOLERANCE_M);
      expect(Math.abs(sole.z - pedal.z), `cycle ${cycle}`).toBeLessThan(PEDAL_TOLERANCE_M);
    }
  });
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
    const parts = restingParts(target);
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

  function exercising(sim: PlayerSim) {
    if (sim.activity.kind !== "exercising") throw new Error("not exercising");
    return sim.activity;
  }

  /** Steps until the character repeats the exercise; every frame goes to `each`. */
  function getOn(sim: PlayerSim, life: SquareLife, each?: () => void): void {
    for (let t = 0; t < 15 && exercising(sim).phase === "taking"; t += DT) {
      stepActivity(sim, life, DT, false);
      each?.();
    }
    expect(exercising(sim).phase).toBe("repeating");
  }

  /** Steps until the character is off the station again. */
  function getOff(sim: PlayerSim, life: SquareLife, each?: () => void): void {
    for (let t = 0; t < 15 && sim.activity.kind === "exercising"; t += DT) {
      stepActivity(sim, life, DT, false);
      if (sim.activity.kind === "exercising") each?.();
    }
  }

  it.each(GYM_STATIONS.map((item) => item.id))(
    "%s: walks there and takes it, lifted onto the equipment",
    (id) => {
      const { sim, life, target } = arriveAt(id);
      expect(sim.activity).toMatchObject({
        kind: "exercising",
        stationId: id,
        posture: POSTURE_OF_STATION[target.kind],
        phase: "taking",
      });
      getOn(sim, life);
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
      getOn(sim, life);
      const amounts: number[] = [];
      for (let t = 0; t < target.repPeriodS * 3; t += DT) {
        stepActivity(sim, life, DT, false);
        amounts.push(exercising(sim).rep.amount);
      }
      expect(Math.max(...amounts)).toBeCloseTo(1, 1);
      expect(Math.min(...amounts)).toBe(0);
      if (sim.activity.kind !== "exercising") throw new Error("not exercising");
      expect(sim.activity.rep.count).toBeGreaterThanOrEqual(2);
    },
  );

  it.each(GYM_STATIONS.map((item) => item.id))(
    "%s: gets on and off without a jump, and repeats only in between",
    (id) => {
      const { sim, life } = arriveAt(id);
      let last = sim.mount?.position.clone() ?? new Vector3(NaN);
      const smooth = () => {
        const at = sim.mount?.position ?? new Vector3(NaN);
        expect(at.distanceTo(last), exercising(sim).stage.kind).toBeLessThan(MAX_BODY_STEP_M);
        last = at.clone();
      };
      let seconds = 0;
      getOn(sim, life, () => {
        seconds += DT;
        expect(exercising(sim).rep).toEqual({ amount: 0, count: 0 });
        smooth();
      });
      // Long enough to be seen, short enough not to be waited for.
      expect(seconds).toBeGreaterThan(GYM_TRANSITION.settleS);
      expect(seconds).toBeLessThan(6);
      for (let t = 0; t < 1; t += DT) {
        stepActivity(sim, life, DT, false);
        smooth();
      }
      standUp(sim, life, false);
      expect(exercising(sim).phase).toBe("leaving");
      let left = 0;
      getOff(sim, life, () => {
        left += DT;
        smooth();
      });
      expect(left).toBeLessThan(6);
      expect(sim.activity.kind).toBe("none");
    },
  );

  it("walks back to where it stood before: Kalk (standUp) gets off step by step and lets go of its parts", () => {
    for (const { id } of GYM_STATIONS) {
      const { sim, life, target, parts } = arriveAt(id);
      const { from } = exercising(sim);
      getOn(sim, life);
      for (let t = 0; t < 1.5; t += DT) stepActivity(sim, life, DT, false);
      for (const pivot of parts.values()) expect(pivot.userData.occupied, id).toBe(true);
      standUp(sim, life, false);
      getOff(sim, life);
      expect(sim.activity.kind, id).toBe("none");
      expect(sim.mount, id).toBeNull();
      expect(sim.follower.x, id).toBeCloseTo(from.x, 6);
      expect(sim.follower.z, id).toBeCloseTo(from.z, 6);
      const resting = restingParts(target);
      for (const [name, pivot] of parts) {
        expect(pivot.userData.occupied, id).not.toBe(true);
        const rest = resting.get(name)?.position ?? new Vector3(NaN);
        // It was put back, not dropped: the last frame of leaving has it where it rests.
        expect(pivot.position.distanceTo(rest), name).toBeCloseTo(0, 6);
      }
    }
  });

  it("carries out what was asked for meanwhile once it is off the station (leaveStation)", () => {
    const { sim, life } = arriveAt(STATION_IDS.legPress);
    getOn(sim, life);
    let done = 0;
    expect(leaveStation(sim, false, () => (done += 1))).toBe(true);
    getOff(sim, life, () => expect(done).toBe(0));
    expect(done).toBe(1);
    // Under reduced motion it is off at once: the caller goes on by itself.
    const reduced = arriveAt(STATION_IDS.legPress, true);
    expect(leaveStation(reduced.sim, true, () => (done += 1))).toBe(false);
  });

  it("does the last thing asked for while getting off: standing up drops a waiting walk", () => {
    const { sim, life } = arriveAt(STATION_IDS.legPress);
    getOn(sim, life);
    const done: string[] = [];
    leaveStation(sim, false, () => done.push("first"));
    leaveStation(sim, false, () => done.push("second"));
    getOff(sim, life);
    expect(done).toEqual(["second"]);

    const other = arriveAt(STATION_IDS.legPress);
    leaveStation(other.sim, false, () => done.push("dropped"));
    // A walking key or "Kalk": only off the station.
    standUp(other.sim, other.life, false);
    getOff(other.sim, other.life);
    expect(done).toEqual(["second"]);
  });

  it("is off at once when reduced motion is turned on while getting off, and does what was asked", () => {
    const { sim, life } = arriveAt(STATION_IDS.benchPress);
    getOn(sim, life);
    let done = 0;
    leaveStation(sim, false, () => (done += 1));
    stepActivity(sim, life, DT, false);
    stepActivity(sim, life, DT, true);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    expect(done).toBe(1);
  });

  it("keeps the follower (the mark, the camera) with the feet on the way to the equipment", () => {
    const { sim, life } = arriveAt(STATION_IDS.benchPress);
    getOn(sim, life, () => {
      if (exercising(sim).stage.kind !== "walk") return;
      expect(sim.follower.x).toBeCloseTo(sim.mount?.position.x ?? NaN, 6);
      expect(sim.follower.z).toBeCloseTo(sim.mount?.position.z ?? NaN, 6);
    });
  });

  it("leaves the bike's cranks where they stopped, and goes on from there", () => {
    const { sim, life, target, parts } = arriveAt(STATION_IDS.bike);
    const crank = parts.get(GYM_NAMES.bikeCrank);
    const [part] = target.moving;
    if (!crank || !part) throw new Error("the bike has cranks");
    getOn(sim, life);
    for (let t = 0; t < 3.1; t += DT) stepActivity(sim, life, DT, false);
    standUp(sim, life, false);
    getOff(sim, life);
    const stopped = crank.quaternion.clone();
    settleStationPart(crank, crank.position.clone(), new Quaternion(), 1);
    expect(crank.quaternion.angleTo(stopped)).toBeCloseTo(0, 6);
    visit(sim, life, { kind: "station", stationId: target.id }, getWorldGrid(), false);
    walkUntilThere(sim, life, false);
    stepActivity(sim, life, DT, false);
    expect(exercising(sim).phase).toBe("taking");
    expect(crank.quaternion.angleTo(stopped)).toBeCloseTo(0, 6);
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
      expect(exercising(sim).phase, target.id).toBe("repeating");
      expect(sim.activity.kind, target.id).toBe("exercising");
      expect(sim.mount, target.id).not.toBeNull();
      for (let t = 0; t < target.repPeriodS * 2; t += DT) {
        stepActivity(sim, life, DT, true);
        if (sim.activity.kind !== "exercising") throw new Error("it stopped by itself");
        expect(sim.activity.rep).toEqual({ amount: 0, count: 0 });
      }
      // Each part stays in the hands' first place.
      const start = restingParts(target);
      moveStationParts(gettingOn(target), start, repeating(0));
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
    getOn(sim, life);
    for (let t = 0; t < 3; t += DT) {
      stepActivity(sim, life, DT, false);
      heights.push(barbell.position.y);
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
  });
});
