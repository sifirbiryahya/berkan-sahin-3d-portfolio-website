import { Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import {
  BARBELL,
  BENCH_PAD_TOP_M,
  BENCH_PRESS,
  PLATE,
  PULLUP,
  PULLUP_BAR,
  PULLUP_DETAIL,
  STATION_IDS,
  benchBarLocal,
  stationById,
  type Station,
} from "@/config/gym";
import { itemPoint } from "@/config/park";
import { ARM_LENGTH_M } from "@/config/park/fit";
import { degToRad } from "@/lib/geometry";

import { exerciseRep } from "./rep";
import { createDummy, hatBrimPoints } from "./dummy";

/**
 * Clearances measured on the real skeleton (stage 15E'): the hat's brim against the pad and the
 * pull-up bar, and the lifter's arms against the barbell's plates and the rack's uprights. The two
 * fixes behind them: a nod of the head on the bench and a tipped head at the top of the pull-up.
 */

const SAMPLES = 41;
/** The brim keeps at least this much clear of the pad's top and of the bar's grips (metres). */
const BRIM_MARGIN_M = 0.01;
const BAR_MARGIN_M = 0.04;
/** The arm's half thickness (the coat's sleeve, scaled with the character) and the gap kept to the rack. */
const ARM_RADIUS_M = 0.1;
const RACK_MARGIN_M = 0.03;

function station(id: string): Station {
  const found = stationById(id);
  if (!found) throw new Error(`no station ${id}`);
  return found;
}

function amounts(stationData: Station): number[] {
  return Array.from(
    { length: SAMPLES },
    (_, i) => exerciseRep((i / SAMPLES) * stationData.repPeriodS, stationData, false).amount,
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

describe("the hat brim on the pull-up bar", () => {
  const dummy = createDummy();
  const pullup = station(STATION_IDS.pullup);
  const bar = itemPoint(PULLUP.item, { x: 0, y: PULLUP_BAR.y, z: PULLUP_BAR.z });

  it("passes the bar clear of its grips all through a repetition", () => {
    let closest = Infinity;
    for (const amount of amounts(pullup)) {
      dummy.pose(pullup, amount);
      for (const point of hatBrimPoints(dummy.rig)) {
        closest = Math.min(closest, Math.hypot(point.y - bar.y, point.z - bar.z));
      }
    }
    expect(closest).toBeGreaterThanOrEqual(PULLUP_DETAIL.grip.radiusM + BAR_MARGIN_M);
  });

  it("tips the head back at the top of the pull-up", () => {
    expect(CHARACTER.pose.postures.pullup.headDeg.peak).toBeLessThan(0);
  });
});

describe("the hat brim on the bench press", () => {
  const dummy = createDummy();
  const bench = station(STATION_IDS.benchPress);
  const { pad } = BENCH_PRESS;

  it("stays over the pad's top all through a repetition", () => {
    for (const amount of amounts(bench)) {
      dummy.pose(bench, amount);
      for (const point of hatBrimPoints(dummy.rig)) {
        const local = toItem(BENCH_PRESS.item, point);
        const overPad = Math.abs(local.x) < pad.width / 2 && local.z > pad.from && local.z < pad.to;
        if (overPad) {
          expect(point.y, `rep ${amount}`).toBeGreaterThanOrEqual(BENCH_PAD_TOP_M + BRIM_MARGIN_M);
        }
      }
    }
  });

  it("tucks the chin (the head nods forward) while lying", () => {
    expect(CHARACTER.pose.postures.benchPress.headDeg).toBeGreaterThan(0);
  });
});

describe("the arms on the bench press", () => {
  const dummy = createDummy();
  const bench = station(STATION_IDS.benchPress);
  const { rack } = BENCH_PRESS;
  const uprightFace = rack.halfWidth - rack.size / 2;
  const plateFace = (BARBELL.plateOffsets[0] ?? 0) - PLATE.thicknessM / 2;
  const uprightZ = benchBarLocal(0).z - rack.behindBarM;

  /** The joints of both arms (shoulder, elbow, hand) in the bench's frame, over a repetition. */
  function armPoints(amount: number) {
    dummy.pose(bench, amount);
    const glove = new Vector3(0, -ARM_LENGTH_M.fore, 0);
    return [dummy.rig.upperArmL, dummy.rig.upperArmR, dummy.rig.forearmL, dummy.rig.forearmR]
      .flatMap((joint) => [
        joint.getWorldPosition(new Vector3()),
        joint.localToWorld(glove.clone()),
      ])
      .map((point) => toItem(BENCH_PRESS.item, point));
  }

  it("stay inside the rack's uprights and the plates, sideways", () => {
    for (const amount of amounts(bench)) {
      for (const point of armPoints(amount)) {
        expect(Math.abs(point.x) + ARM_RADIUS_M, `rep ${amount}`).toBeLessThanOrEqual(
          uprightFace - RACK_MARGIN_M,
        );
        expect(Math.abs(point.x) + ARM_RADIUS_M, `rep ${amount}`).toBeLessThanOrEqual(
          plateFace - RACK_MARGIN_M,
        );
      }
    }
  });

  it("stay in front of the uprights (towards the feet), never behind the rack", () => {
    for (const amount of amounts(bench)) {
      for (const point of armPoints(amount)) {
        expect(point.z - ARM_RADIUS_M, `rep ${amount}`).toBeGreaterThanOrEqual(
          uprightZ + rack.size / 2 + RACK_MARGIN_M,
        );
      }
    }
  });
});
