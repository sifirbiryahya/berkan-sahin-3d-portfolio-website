import { describe, expect, it } from "vitest";

import { BUMPER_AREA, BUMPER_RIVALS, BUMPER_SIM, BUMPER_VEHICLE } from "@/config/lunapark/bumper";

import { isDocked, returnVehicle, steerVehicleTo } from "../vehicleRuntime";
import { createBumperArena, stepArena, type ArenaCar, type BumperArena } from "./bumperArena";

const DT = 1 / 60;
const MINUTE_S = 60;
const TOLERANCE_M = 0.02;

function carsInside(arena: BumperArena): boolean {
  const r = BUMPER_SIM.radiusM - TOLERANCE_M;
  return arena.cars.every(
    ({ state: { x, z, yaw, speed } }) =>
      Number.isFinite(yaw + speed) &&
      x >= BUMPER_AREA.minX + r &&
      x <= BUMPER_AREA.maxX - r &&
      z >= BUMPER_AREA.minZ + r &&
      z <= BUMPER_AREA.maxZ - r,
  );
}

function nearestPairM(cars: readonly ArenaCar[]): number {
  let least = Infinity;
  cars.forEach((a, i) =>
    cars.slice(i + 1).forEach((b) => {
      least = Math.min(least, Math.hypot(a.state.x - b.state.x, a.state.z - b.state.z));
    }),
  );
  return least;
}

function momentum(cars: readonly ArenaCar[]): { x: number; z: number } {
  return cars.reduce(
    (sum, { state, push }) => ({
      x: sum.x + Math.sin(state.yaw) * state.speed + push.x,
      z: sum.z + Math.cos(state.yaw) * state.speed + push.z,
    }),
    { x: 0, z: 0 },
  );
}

function rivalsOf(arena: BumperArena): readonly ArenaCar[] {
  return arena.cars.filter((car) => car.brain !== null);
}

describe("the bumper cars' arena", () => {
  it("starts with every car in its place and leaves them there while nobody drives", () => {
    const arena = createBumperArena();
    expect(arena.cars).toHaveLength(1 + BUMPER_RIVALS.length);
    for (let t = 0; t < 2; t += DT) stepArena(arena, "idle", DT, false);
    expect(arena.cars.every(isDocked)).toBe(true);
    expect(arena.bumps).toBe(0);
  });

  it("keeps five cars in play for minutes: inside the wall, apart, bumping, none of them stuck", () => {
    const arena = createBumperArena();
    const moved = arena.cars.map(() => 0);
    const last = arena.cars.map(({ state }) => ({ x: state.x, z: state.z }));
    const longestRest = arena.cars.map(() => 0);
    const rest = arena.cars.map(() => 0);
    let closest = Infinity;
    for (let t = 0; t < 3 * MINUTE_S; t += DT) {
      stepArena(arena, "driving", DT, false);
      expect(carsInside(arena)).toBe(true);
      closest = Math.min(closest, nearestPairM(arena.cars));
      arena.cars.forEach(({ state }, index) => {
        const from = last[index];
        if (!from) return;
        const step = Math.hypot(state.x - from.x, state.z - from.z);
        moved[index] = (moved[index] ?? 0) + step;
        rest[index] = step < 0.1 * DT ? (rest[index] ?? 0) + DT : 0;
        longestRest[index] = Math.max(longestRest[index] ?? 0, rest[index] ?? 0);
        from.x = state.x;
        from.z = state.z;
      });
    }
    expect(closest).toBeGreaterThan(BUMPER_SIM.radiusM * 2 - 0.12);
    expect(arena.bumps).toBeGreaterThan(20);
    // The visitor's car (index 0) is not steered here; the rivals never rest for long.
    for (let index = 1; index < arena.cars.length; index += 1) {
      expect(moved[index]).toBeGreaterThan(3 * MINUTE_S);
      expect(longestRest[index]).toBeLessThan(4);
    }
  });

  it("trades speed in a bump: the whole momentum stays the same", () => {
    const arena = createBumperArena();
    const [a, b] = arena.cars;
    if (!a || !b) throw new Error("no cars");
    // Out of the rivals' way: they are docked at the wall and this is one frame.
    Object.assign(a.state, { x: -62, z: 82, yaw: Math.PI / 2, speed: 4 });
    Object.assign(b.state, { x: -60.5, z: 82.6, yaw: -Math.PI / 2, speed: 3 });
    const before = momentum([a, b]);
    // A frame so short that nothing but the bump changes the speeds.
    stepArena(arena, "driving", 1e-6, false);
    const after = momentum([a, b]);
    expect(arena.bumps).toBe(1);
    expect(after.x).toBeCloseTo(before.x, 3);
    expect(after.z).toBeCloseTo(before.z, 3);
    // Thrown back: the first now moves west.
    expect(Math.sin(a.state.yaw) * a.state.speed + a.push.x).toBeLessThan(0);
  });

  it("throws a car that hits the wall head-on back from it", () => {
    const arena = createBumperArena();
    const { player } = arena;
    Object.assign(player.state, { x: -62, z: BUMPER_AREA.minZ + 1.2, yaw: Math.PI, speed: 4.5 });
    let farthest = 0;
    for (let t = 0; t < 0.8; t += DT) {
      stepArena(arena, "driving", DT, false);
      farthest = Math.max(farthest, player.state.z - BUMPER_AREA.minZ);
    }
    expect(farthest).toBeGreaterThan(BUMPER_SIM.radiusM + 0.4);
  });

  it("drives the visitor's car to a clicked point", () => {
    const arena = createBumperArena();
    const { player } = arena;
    steerVehicleTo(player, -60, 80);
    let nearest = Infinity;
    for (let t = 0; t < 12; t += DT) {
      stepArena(arena, "driving", DT, false);
      nearest = Math.min(nearest, Math.hypot(player.state.x + 60, player.state.z - 80));
    }
    expect(nearest).toBeLessThan(2);
  });

  it("brings every car home when the round is over, also from a crowd", () => {
    const arena = createBumperArena();
    for (let t = 0; t < 20; t += DT) stepArena(arena, "driving", DT, false);
    returnVehicle(arena.player);
    let seconds = 0;
    while (!arena.cars.every(isDocked) && seconds < 30) {
      stepArena(arena, "idle", DT, false);
      seconds += DT;
    }
    expect(seconds).toBeLessThan(15);
    const { x, z } = BUMPER_VEHICLE.dock;
    expect(Math.hypot(arena.player.state.x - x, arena.player.state.z - z)).toBeLessThan(0.05);
  });

  it("under reduced motion moves only the visitor's car, and the parked rivals are solid", () => {
    const arena = createBumperArena();
    const [first] = rivalsOf(arena);
    if (!first) throw new Error("no rival");
    const { player } = arena;
    Object.assign(player.state, { x: first.state.x + 3, z: first.state.z, yaw: -Math.PI / 2 });
    player.control.strafe = -1;
    for (let t = 0; t < 4; t += DT) {
      stepArena(arena, "driving", DT, true);
      expect(nearestPairM(arena.cars)).toBeGreaterThan(BUMPER_SIM.radiusM * 2 - TOLERANCE_M);
    }
    expect(rivalsOf(arena).every(isDocked)).toBe(true);
    expect(arena.bumps).toBeGreaterThan(0);
    // Off: the empty car is in its place at once.
    player.control.strafe = 0;
    stepArena(arena, "idle", DT, true);
    expect(isDocked(player)).toBe(true);
  });

  it("ignores a frame without time", () => {
    const arena = createBumperArena();
    const before = JSON.stringify(arena.cars.map(({ state }) => state));
    for (const dt of [0, -1, Number.NaN, Infinity]) stepArena(arena, "driving", dt, false);
    expect(JSON.stringify(arena.cars.map(({ state }) => state))).toBe(before);
  });
});
