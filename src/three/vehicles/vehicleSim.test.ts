import { describe, expect, it } from "vitest";

import { BOAT_SIM, SEA_AREA, SEA_CIRCLES, SEA_RECTS } from "@/config/pier/boat";

import { collideVehicle, type VehicleState, type VehicleWorld } from "./collide";
import {
  createVehicleInput,
  createVehicleState,
  stepVehicle,
  topSpeed,
  wrapAngle,
  type VehicleInput,
} from "./vehicleSim";

const DT = 1 / 60;
const FPS = 60;
/** An empty open sea: a big box and nothing in it. */
const OPEN: VehicleWorld = {
  area: { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 },
  circles: [],
  rects: [],
};
const SEA: VehicleWorld = { area: SEA_AREA, circles: SEA_CIRCLES, rects: SEA_RECTS };
const SECONDS_TO_TOP_SPEED = 6;
const HALF_TURN = Math.PI;
const QUARTER_TURN = Math.PI / 2;
const FULL_TURN = Math.PI * 2;
const LONG_RUN_STEPS = 20_000;
/** How many steps a random input is held for in the long run (as keys are held). */
const HOLD_STEPS = 40;
/** The frame times of the long run: normal, a slow one, none at all and a very long one. */
const FRAME_TIMES = [DT, DT, 1 / 30, 0, 0.5] as const;
const TOLERANCE = 1e-6;
const RECT = { minX: 0, maxX: 10, minZ: 0, maxZ: 4 };

function input(headingX: number, headingZ: number, throttle: number, boost = false): VehicleInput {
  return { headingX, headingZ, throttle, boost };
}

function run(
  state: VehicleState,
  steps: number,
  asked: VehicleInput,
  world: VehicleWorld = OPEN,
): void {
  for (let i = 0; i < steps; i += 1) stepVehicle(state, asked, DT, BOAT_SIM, world);
}

/** A small deterministic generator (mulberry32) so the long run is the same every time. */
function seeded(seed: number): () => number {
  const increment = 0x6d2b79f5;
  const range = 4294967296;
  let a = seed;
  return () => {
    a += increment;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / range;
  };
}

function isFinite(state: VehicleState): boolean {
  return Number.isFinite(state.x + state.z + state.yaw + state.speed);
}

describe("vehicle speed", () => {
  it("accelerates at the configured rate and never goes past the top speed", () => {
    const state = createVehicleState();
    const steps = 30;
    run(state, steps, input(0, 1, 1));
    expect(state.speed).toBeCloseTo(BOAT_SIM.accelerationMps2 * steps * DT, 6);
    run(state, SECONDS_TO_TOP_SPEED * FPS, input(0, 1, 1));
    expect(state.speed).toBe(BOAT_SIM.maxSpeedMps);
  });

  it("goes faster with the boost, up to the boosted top speed", () => {
    const state = createVehicleState();
    run(state, SECONDS_TO_TOP_SPEED * 2 * FPS, input(0, 1, 1, true));
    expect(state.speed).toBe(topSpeed(BOAT_SIM, true));
    expect(state.speed).toBeGreaterThan(BOAT_SIM.maxSpeedMps);
  });

  it("holds a part of the top speed for a part of the throttle", () => {
    const state = createVehicleState();
    run(state, SECONDS_TO_TOP_SPEED * FPS, input(0, 1, 0.5));
    expect(state.speed).toBeCloseTo(BOAT_SIM.maxSpeedMps / 2, 6);
  });

  it("slows down by the water's drag with no throttle and comes to rest", () => {
    const state: VehicleState = { x: 0, z: 0, yaw: 0, speed: BOAT_SIM.maxSpeedMps };
    const steps = 30;
    run(state, steps, input(0, 0, 0));
    expect(state.speed).toBeCloseTo(BOAT_SIM.maxSpeedMps - BOAT_SIM.brakeMps2 * steps * DT, 6);
    run(state, SECONDS_TO_TOP_SPEED * FPS, input(0, 0, 0));
    expect(state.speed).toBe(0);
    const { x, z } = state;
    run(state, FPS, input(0, 0, 0));
    expect(state.x).toBe(x);
    expect(state.z).toBe(z);
  });

  it("goes the way it points: yaw 0 is south (+z), a quarter turn is east (+x)", () => {
    const cruise = 4;
    const south: VehicleState = { x: 0, z: 0, yaw: 0, speed: cruise };
    run(south, FPS, input(0, 0, 1));
    expect(south.z).toBeGreaterThan(0);
    expect(Math.abs(south.x)).toBeLessThan(TOLERANCE);
    const east: VehicleState = { x: 0, z: 0, yaw: QUARTER_TURN, speed: cruise };
    run(east, FPS, input(0, 0, 1));
    expect(east.x).toBeGreaterThan(0);
    expect(Math.abs(east.z)).toBeLessThan(TOLERANCE);
  });
});

describe("vehicle turning", () => {
  it("turns towards the heading it is asked for and settles on it", () => {
    const state: VehicleState = { x: 0, z: 0, yaw: 0, speed: BOAT_SIM.maxSpeedMps };
    // Heading east on the screen: +x.
    run(state, 4 * FPS, input(1, 0, 1));
    expect(state.yaw).toBeCloseTo(QUARTER_TURN, 6);
    // And on to the north (-z): half a turn from the south.
    run(state, 6 * FPS, input(0, -1, 1));
    expect(Math.abs(wrapAngle(state.yaw - HALF_TURN))).toBeLessThan(TOLERANCE);
  });

  it("keeps its heading when the input has none", () => {
    const yaw = 1.2;
    const state: VehicleState = { x: 0, z: 0, yaw, speed: 5 };
    run(state, 2 * FPS, input(0, 0, 1));
    expect(state.yaw).toBeCloseTo(yaw, 9);
  });

  it("does not spin on the spot: a boat at rest keeps its heading whatever it is asked", () => {
    const state = createVehicleState();
    run(state, 2 * FPS, input(1, 0, 0));
    expect(state.yaw).toBe(0);
    expect(state.speed).toBe(0);
  });

  it("turns no faster than the rate its speed allows, and from a crawl slower still", () => {
    const fast: VehicleState = { x: 0, z: 0, yaw: 0, speed: BOAT_SIM.maxSpeedMps };
    stepVehicle(fast, input(0, -1, 1), DT, BOAT_SIM, OPEN);
    expect(Math.abs(wrapAngle(fast.yaw))).toBeLessThanOrEqual(
      BOAT_SIM.maxTurnRateRadS * DT + 1e-12,
    );
    const slow: VehicleState = { x: 0, z: 0, yaw: 0, speed: BOAT_SIM.fullTurnSpeedMps / 4 };
    stepVehicle(slow, input(0, -1, 0), DT, BOAT_SIM, OPEN);
    expect(Math.abs(slow.yaw)).toBeLessThan(BOAT_SIM.maxTurnRateRadS * DT);
    expect(Math.abs(slow.yaw)).toBeGreaterThan(0);
  });

  it("has a smallest turning circle: at the fastest turn it circles no tighter than speed / rate", () => {
    const speed = BOAT_SIM.fullTurnSpeedMps;
    const state: VehicleState = { x: 0, z: 0, yaw: 0, speed };
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < 6 * FPS; i += 1) {
      // Ask for a heading a quarter turn to the left of where it points: it turns at full rate.
      const heading = state.yaw + QUARTER_TURN;
      stepVehicle(
        state,
        input(Math.sin(heading), Math.cos(heading), speed / BOAT_SIM.maxSpeedMps),
        DT,
        BOAT_SIM,
        OPEN,
      );
      minX = Math.min(minX, state.x);
      maxX = Math.max(maxX, state.x);
    }
    const radius = speed / BOAT_SIM.maxTurnRateRadS;
    // About a full circle in 2 pi / rate seconds, which is under the 6 s run.
    expect(FULL_TURN / BOAT_SIM.maxTurnRateRadS).toBeLessThan(6);
    expect(maxX - minX).toBeGreaterThanOrEqual(radius * 2 * 0.95);
  });
});

describe("vehicle steps that are not steps", () => {
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("does nothing for dt %s", (dt) => {
    const state: VehicleState = { x: 1, z: 2, yaw: 0.5, speed: 3 };
    stepVehicle(state, input(1, 0, 1), dt, BOAT_SIM, OPEN);
    expect(state).toEqual({ x: 1, z: 2, yaw: 0.5, speed: 3 });
  });

  it("takes a long frame as at most one step of `maxStepS`", () => {
    const long = createVehicleState();
    const capped = createVehicleState();
    const veryLong = 10;
    stepVehicle(long, input(0, 1, 1), veryLong, BOAT_SIM, OPEN);
    stepVehicle(capped, input(0, 1, 1), BOAT_SIM.maxStepS, BOAT_SIM, OPEN);
    expect(long).toEqual(capped);
  });

  it("ignores a throttle or heading that is not a number", () => {
    const state: VehicleState = { x: 0, z: 0, yaw: 0, speed: 2 };
    stepVehicle(state, input(Number.NaN, Number.NaN, Number.NaN), DT, BOAT_SIM, OPEN);
    expect(isFinite(state)).toBe(true);
  });
});

describe("vehicle collisions", () => {
  const radius = BOAT_SIM.radiusM;
  const { restitution, maxBumpTurnRad } = BOAT_SIM;

  it("pushes it out of a circle and stops it, still pointing the same way, when it hits head-on", () => {
    const rock = { x: 10, z: 0, radius: 3 };
    const world: VehicleWorld = { ...OPEN, circles: [rock] };
    // Head-on from the west, inside the rock's reach.
    const state: VehicleState = {
      x: rock.x - rock.radius - radius + 0.3,
      z: 0,
      yaw: QUARTER_TURN,
      speed: 6,
    };
    expect(collideVehicle(state, radius, world, restitution, maxBumpTurnRad)).toBe(true);
    expect(Math.hypot(state.x - rock.x, state.z)).toBeCloseTo(rock.radius + radius, 9);
    // All of the velocity was into the rock and turns round: a boat cannot reverse, so it stops.
    expect(state.speed).toBe(0);
    expect(state.yaw).toBeCloseTo(QUARTER_TURN, 9);
  });

  it("does not spin round in a frame when it drives straight into a wall at full speed", () => {
    const world: VehicleWorld = { ...OPEN, rects: [RECT] };
    // North of the rectangle's north face, heading south.
    const state: VehicleState = { x: 5, z: -20, yaw: 0, speed: 0 };
    let previous = state.yaw;
    for (let i = 0; i < 10 * FPS; i += 1) {
      stepVehicle(state, input(0, 1, 1), DT, BOAT_SIM, world);
      expect(Math.abs(wrapAngle(state.yaw - previous))).toBeLessThan(1e-6);
      previous = state.yaw;
    }
    expect(state.yaw).toBeCloseTo(0, 9);
    expect(state.z).toBeLessThanOrEqual(RECT.minZ - radius + TOLERANCE);
  });

  it("slides along a wall it is pushed into at a steep angle instead of sticking to it", () => {
    const world: VehicleWorld = { ...OPEN, rects: [RECT] };
    // North of the north face, asked to head south-east (60 degrees off the wall's normal).
    const state: VehicleState = { x: 0.5, z: -20, yaw: 0, speed: 0 };
    run(state, 12 * FPS, input(Math.sin(Math.PI / 3), Math.cos(Math.PI / 3), 1), world);
    expect(state.x).toBeGreaterThan(RECT.maxX);
    expect(state.speed).toBeGreaterThan(0);
  });

  it("turns by at most the bump limit in one hit, however the velocity bounces", () => {
    const rock = { x: 0, z: 0, radius: 3 };
    const world: VehicleWorld = { ...OPEN, circles: [rock] };
    // Nearly head-on but a little to the side: the bounced velocity is almost sideways.
    const yaw = QUARTER_TURN - 0.6;
    const state: VehicleState = { x: -(rock.radius + radius) + 0.2, z: 0.3, yaw, speed: 6 };
    collideVehicle(state, radius, world, restitution, maxBumpTurnRad);
    expect(Math.abs(wrapAngle(state.yaw - yaw))).toBeLessThanOrEqual(maxBumpTurnRad + 1e-9);
  });

  it("keeps the tangential part of the velocity against a circle (a glancing blow slides)", () => {
    const rock = { x: 0, z: 0, radius: 3 };
    const world: VehicleWorld = { ...OPEN, circles: [rock] };
    // On the rock's west side, going north, a little east: the x part goes into it, the z part is along it.
    const speed = 5;
    const yaw = Math.atan2(1, -4);
    const state: VehicleState = { x: -(rock.radius + radius) + 0.2, z: 0, yaw, speed };
    const along = Math.cos(yaw) * speed;
    const into = Math.sin(yaw) * speed;
    collideVehicle(state, radius, world, restitution, maxBumpTurnRad);
    expect(Math.cos(state.yaw) * state.speed).toBeCloseTo(along, 9);
    expect(Math.sin(state.yaw) * state.speed).toBeCloseTo(-into * restitution, 9);
  });

  it("does nothing when it is clear of everything", () => {
    const world: VehicleWorld = { ...OPEN, circles: [{ x: 50, z: 0, radius: 3 }] };
    const state: VehicleState = { x: 0, z: 0, yaw: 1, speed: 4 };
    expect(collideVehicle(state, radius, world, restitution, maxBumpTurnRad)).toBe(false);
    expect(state).toEqual({ x: 0, z: 0, yaw: 1, speed: 4 });
  });

  it("bounces off a rectangle's face and slides along it", () => {
    const world: VehicleWorld = { ...OPEN, rects: [RECT] };
    // Above the north face (z 0), going south and a little east.
    const speed = 5;
    const yaw = Math.atan2(4, 1);
    const state: VehicleState = { x: 5, z: -radius + 0.2, yaw, speed };
    const alongX = Math.sin(yaw) * speed;
    const into = Math.cos(yaw) * speed;
    expect(collideVehicle(state, radius, world, restitution, maxBumpTurnRad)).toBe(true);
    expect(state.z).toBeCloseTo(-radius, 9);
    expect(Math.sin(state.yaw) * state.speed).toBeCloseTo(alongX, 9);
    expect(Math.cos(state.yaw) * state.speed).toBeCloseTo(-into * restitution, 9);
  });

  it("is pushed from a corner of a rectangle along the line from the corner", () => {
    const world: VehicleWorld = { ...OPEN, rects: [RECT] };
    const state: VehicleState = { x: -0.5, z: -0.5, yaw: Math.atan2(1, 1), speed: 4 };
    expect(collideVehicle(state, radius, world, restitution, maxBumpTurnRad)).toBe(true);
    expect(Math.hypot(state.x, state.z)).toBeCloseTo(radius, 9);
    expect(state.x).toBeLessThan(0);
    expect(state.z).toBeLessThan(0);
  });

  it("gets a vehicle whose centre is inside a rectangle out by the nearest side", () => {
    const world: VehicleWorld = { ...OPEN, rects: [RECT] };
    const state: VehicleState = { x: 9, z: 2, yaw: 0, speed: 1 };
    collideVehicle(state, radius, world, restitution, maxBumpTurnRad);
    expect(state.x).toBeCloseTo(RECT.maxX + radius, 9);
  });

  it("keeps the vehicle inside the area, its radius from every edge", () => {
    const area = { minX: 0, maxX: 100, minZ: 0, maxZ: 100 };
    const world: VehicleWorld = { area, circles: [], rects: [] };
    const state: VehicleState = { x: 50, z: 50, yaw: QUARTER_TURN, speed: BOAT_SIM.maxSpeedMps };
    run(state, 20 * FPS, input(1, 0, 1), world);
    expect(state.x).toBeLessThanOrEqual(area.maxX - radius + 1e-9);
    expect(state.x).toBeGreaterThanOrEqual(area.minX + radius - 1e-9);
  });

  it("is never left overlapping an obstacle after a step into it", () => {
    const rock = { x: 20, z: 0, radius: 4 };
    const world: VehicleWorld = { ...OPEN, circles: [rock] };
    const state: VehicleState = { x: 0, z: 0, yaw: QUARTER_TURN, speed: 0 };
    for (let i = 0; i < 30 * FPS; i += 1) {
      stepVehicle(state, input(1, 0, 1), DT, BOAT_SIM, world);
      expect(Math.hypot(state.x - rock.x, state.z)).toBeGreaterThanOrEqual(
        rock.radius + radius - TOLERANCE,
      );
    }
  });
});

describe("vehicle simulation over a long run", () => {
  it("never turns a number into NaN and stays in the sea, whatever the keys do", () => {
    const next = seeded(12345);
    const state: VehicleState = { x: 80, z: 90, yaw: 0, speed: 0 };
    const asked = createVehicleInput();
    const radius = BOAT_SIM.radiusM;
    const idleShare = 0.2;
    const coastShare = 0.15;
    const boostShare = 0.3;
    for (let i = 0; i < LONG_RUN_STEPS; i += 1) {
      if (i % HOLD_STEPS === 0) {
        const heading = next() * FULL_TURN;
        const idle = next() < idleShare;
        asked.headingX = idle ? 0 : Math.sin(heading);
        asked.headingZ = idle ? 0 : Math.cos(heading);
        asked.throttle = next() < coastShare ? 0 : 1;
        asked.boost = next() < boostShare;
      }
      stepVehicle(state, asked, FRAME_TIMES[i % FRAME_TIMES.length] ?? DT, BOAT_SIM, SEA);
      expect(isFinite(state)).toBe(true);
      expect(state.speed).toBeGreaterThanOrEqual(0);
      expect(state.speed).toBeLessThanOrEqual(topSpeed(BOAT_SIM, true) + TOLERANCE);
      expect(state.x).toBeGreaterThanOrEqual(SEA_AREA.minX + radius - TOLERANCE);
      expect(state.x).toBeLessThanOrEqual(SEA_AREA.maxX - radius + TOLERANCE);
      expect(state.z).toBeGreaterThanOrEqual(SEA_AREA.minZ + radius - TOLERANCE);
      expect(state.z).toBeLessThanOrEqual(SEA_AREA.maxZ - radius + TOLERANCE);
    }
  });
});
