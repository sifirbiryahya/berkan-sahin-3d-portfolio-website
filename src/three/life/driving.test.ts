import { beforeEach, describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { BUMPER_VEHICLE } from "@/config/lunapark/bumper";
import { BUMPER } from "@/config/lunapark/names";
import { SEATING } from "@/config/squareLife";
import { VEHICLE_WAIT_TEXT } from "@/config/usables";
import { SPAWN_POINT } from "@/config/world";

import { createPlayerSim, placePlayer, type PlayerSim } from "../character/playerSim";
import { stepFollower } from "../movement/follower";
import { getWorldGrid } from "../navigation/worldGrid";
import { stepArena } from "../vehicles/arena/bumperArena";
import { isDocked } from "../vehicles/vehicleRuntime";
import { driveVehicleTo, vehicleModeOf } from "./driving";
import {
  createSquareLife,
  endActivity,
  standUp,
  stepActivity,
  visit,
  type SquareLife,
} from "./squareLife";

const DT = 1 / 30;
const TARGET = { kind: "vehicle", vehicleId: BUMPER.id } as const;
const { boarding } = BUMPER_VEHICLE.dock;

/** The bumper car as an activity of the character (the boat's own tests are in `squareLife.test.ts`). */
describe("driving a bumper car", () => {
  let sim: PlayerSim;
  let life: SquareLife;

  function run(seconds: number, reducedMotion = false, until?: () => boolean): number {
    let t = 0;
    for (; t < seconds && !until?.(); t += DT) {
      stepArena(life.arena, vehicleModeOf(sim, "bumper"), DT, reducedMotion);
      stepActivity(sim, life, DT, reducedMotion);
      stepFollower(sim.follower, DT);
    }
    return t;
  }

  const kind = () => sim.activity.kind;

  function board(reducedMotion = false): void {
    expect(visit(sim, life, TARGET, getWorldGrid(), reducedMotion)).toBe(true);
    run(30, reducedMotion, () => kind() === "driving");
    run(SEATING.sitDownS + DT * 2, reducedMotion);
    expect(vehicleModeOf(sim, "bumper")).toBe("driving");
    expect(vehicleModeOf(sim, "boat")).toBe("idle");
  }

  beforeEach(() => {
    sim = createPlayerSim(SPAWN_POINT, CHARACTER.spawnYawDeg);
    life = createSquareLife();
    placePlayer(sim, { x: boarding.x + 1.2, z: boarding.z }, 0);
  });

  it("walks to the gate, gets in, and the character goes with the car", () => {
    board();
    life.arena.player.control.strafe = -1;
    run(2);
    const { state } = life.arena.player;
    expect(state.x).toBeLessThan(BUMPER_VEHICLE.dock.x - 2);
    expect(sim.follower.x).toBeCloseTo(state.x, 5);
    expect(sim.mount?.position.y).toBeGreaterThan(-1);
  });

  it('drives back by itself on "İn" and lets the character off at the gate', () => {
    board();
    driveVehicleTo(sim, life, -64, 80);
    run(5);
    standUp(sim, life, false);
    expect(vehicleModeOf(sim, "bumper")).toBe("returning");
    const seconds = run(20, false, () => kind() === "none");
    expect(seconds).toBeLessThanOrEqual(BUMPER_VEHICLE.back.timeoutS + DT);
    expect(sim.follower).toMatchObject(boarding);
    // The empty cars park by themselves.
    run(15);
    expect(life.arena.cars.every(isDocked)).toBe(true);
  });

  it('gets off at once on a second "İn", and the next ride waits until the car is back', () => {
    board();
    driveVehicleTo(sim, life, -66, 78);
    run(5);
    standUp(sim, life, false);
    standUp(sim, life, false);
    expect(kind()).toBe("none");
    expect(isDocked(life.arena.player)).toBe(false);
    expect(visit(sim, life, TARGET, getWorldGrid(), false)).toBe(true);
    run(DT * 4);
    expect(kind()).toBe("heading");
    run(20, false, () => kind() === "driving");
    expect(kind()).toBe("driving");
  });

  it("can be driven under reduced motion, and gets off at once", () => {
    board(true);
    life.arena.player.control.strafe = -1;
    run(1.5, true);
    expect(life.arena.player.state.x).toBeLessThan(BUMPER_VEHICLE.dock.x - 1);
    standUp(sim, life, true);
    expect(kind()).toBe("none");
    expect(sim.follower).toMatchObject(boarding);
  });

  it("lets the car go when another thing ends the ride", () => {
    board();
    endActivity(sim, life, false);
    run(15);
    expect(isDocked(life.arena.player)).toBe(true);
  });

  it("waits at the gate, told so once, while the car is still on its way back", () => {
    life.arena.player.state.x -= 5;
    expect(visit(sim, life, TARGET, getWorldGrid(), false)).toBe(true);
    for (let t = 0; t < 2; t += DT) {
      // The car is not stepped: it stays out on the floor.
      stepActivity(sim, life, DT, false);
      stepFollower(sim.follower, DT);
    }
    expect(kind()).toBe("heading");
    expect(life.notice).toEqual({ text: VEHICLE_WAIT_TEXT, count: 1 });
    life.arena.player.state.x += 5;
    run(1);
    expect(kind()).toBe("driving");
  });
});
