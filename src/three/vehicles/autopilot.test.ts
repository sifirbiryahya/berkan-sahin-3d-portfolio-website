import { describe, expect, it } from "vitest";

import {
  AUTOPILOT,
  BOAT_DOCK,
  BOAT_RETURN,
  BOAT_SIM,
  BOAT_WAKE,
  SEA_AREA,
  SEA_CIRCLES,
  SEA_RECTS,
} from "@/config/pier/boat";
import { CASTLE, LIGHTHOUSE } from "@/config/scenery";

import {
  createBoatRuntime,
  distanceToDock,
  hasReturned,
  isDocked,
  returnVehicle,
  stepDriven,
  steerVehicleTo,
  dockBoat,
  type BoatRuntime,
} from "./vehicleRuntime";
import { pushTrail } from "./wakeTrail";
import { autopilotInput, autopilotTarget, createAutopilot, driveTo } from "./autopilot";
import { freeTarget, planRoute } from "./route";
import { createVehicleInput, stepVehicle } from "./vehicleSim";

const DT = 1 / 60;
const FPS = 60;
const SEA = { area: SEA_AREA, circles: SEA_CIRCLES, rects: SEA_RECTS };
/** The most a trip to a clicked point may take in these tests. */
const TRIP_LIMIT_S = 90;
/** Where the boat may be asked to go: open sea, the lee of the castle island, near the rocks. */
const TARGETS = [
  { x: 110, z: 20 },
  { x: 60, z: 140 },
  { x: 150, z: -60 },
  { x: LIGHTHOUSE.position.x + 20, z: LIGHTHOUSE.position.z + 4 },
] as const;
/** Starting points of the way back: near, far, behind the castle island, among the ships, by a pier. */
const RETURN_STARTS = [
  { x: BOAT_DOCK.x + 6, z: BOAT_DOCK.z + 4 },
  { x: 160, z: 120 },
  { x: CASTLE.position.x + 70, z: CASTLE.position.z + 20 },
  { x: CASTLE.position.x + 45, z: CASTLE.position.z + 10 },
  { x: 80, z: -10 },
  { x: LIGHTHOUSE.position.x + 12, z: LIGHTHOUSE.position.z },
  { x: 90, z: 30 },
  { x: 60, z: 90 },
  { x: 50, z: 60 },
] as const;
/**
 * Starts so far away (the far side of the castle island, the north end of the sea) that the way back
 * takes longer than `BOAT_RETURN.timeoutS`: the ride then puts the boat at its mooring itself. They
 * still must get there by their own means, round the island and the pier, not be stuck on them.
 */
const FAR_STARTS = [
  { x: CASTLE.position.x + 45, z: CASTLE.position.z - 45 },
  { x: CASTLE.position.x + 10, z: CASTLE.position.z - 55 },
  { x: SEA_AREA.maxX - 10, z: SEA_AREA.minZ + 10 },
] as const;
/** A far start gets there in at most this many times the timeout. */
const FAR_TIMEOUT_FACTOR = 2;

function boatAt(x: number, z: number, yaw = 0): BoatRuntime {
  const boat = createBoatRuntime();
  boat.state.x = x;
  boat.state.z = z;
  boat.state.yaw = yaw;
  return boat;
}

/** Steps the boat until `done`, or the limit. Returns the seconds it took. */
function runUntil(
  boat: BoatRuntime,
  mode: "driving" | "returning",
  limitS: number,
  done: () => boolean,
): number {
  for (let i = 0; i < limitS * FPS; i += 1) {
    if (done()) return i / FPS;
    stepDriven(boat, mode, DT);
    expect(Number.isFinite(boat.state.x + boat.state.z + boat.state.yaw)).toBe(true);
  }
  return limitS;
}

describe("the autopilot", () => {
  it.each(TARGETS)("takes the boat to a clicked point and stops within arriveM (%o)", (target) => {
    const boat = boatAt(BOAT_DOCK.x + 8, BOAT_DOCK.z + 10);
    steerVehicleTo(boat, target.x, target.z);
    const goal = autopilotTarget(boat.pilot);
    expect(goal).not.toBeNull();
    const seconds = runUntil(boat, "driving", TRIP_LIMIT_S, () => !boat.pilot.active);
    expect(seconds).toBeLessThan(TRIP_LIMIT_S);
    expect(boat.pilot.arrived).toBe(true);
    expect(
      Math.hypot(boat.state.x - (goal?.x ?? 0), boat.state.z - (goal?.z ?? 0)),
    ).toBeLessThanOrEqual(AUTOPILOT.arriveM);
    // It brakes to the end: it is slow where it stops, and then it comes to rest.
    expect(boat.state.speed).toBeLessThan(BOAT_SIM.maxSpeedMps);
    runUntil(boat, "driving", TRIP_LIMIT_S, () => boat.state.speed === 0);
    expect(boat.state.speed).toBe(0);
  });

  it("is moved out of a rock or a pier when the click is on one", () => {
    const rock = SEA_CIRCLES[0];
    if (!rock) throw new Error("no rocks in the sea");
    const moved = freeTarget({ x: rock.x, z: rock.z }, SEA, BOAT_SIM.radiusM);
    expect(Math.hypot(moved.x - rock.x, moved.z - rock.z)).toBeGreaterThanOrEqual(
      rock.radius + BOAT_SIM.radiusM - 1e-6,
    );
    const deck = SEA_RECTS.find((rect) => rect.id === "pier-deck");
    if (!deck) throw new Error("no deck in the sea");
    const nextToDeck = freeTarget(
      { x: (deck.minX + deck.maxX) / 2, z: (deck.minZ + deck.maxZ) / 2 },
      SEA,
      BOAT_SIM.radiusM,
    );
    const insideDeck =
      nextToDeck.x > deck.minX - BOAT_SIM.radiusM &&
      nextToDeck.x < deck.maxX + BOAT_SIM.radiusM &&
      nextToDeck.z > deck.minZ - BOAT_SIM.radiusM &&
      nextToDeck.z < deck.maxZ + BOAT_SIM.radiusM;
    expect(insideDeck).toBe(false);
  });

  it("clamps a click out at sea's edge into the area", () => {
    const far = freeTarget({ x: 1e6, z: -1e6 }, SEA, BOAT_SIM.radiusM);
    expect(far.x).toBeLessThanOrEqual(SEA_AREA.maxX - BOAT_SIM.radiusM);
    expect(far.z).toBeGreaterThanOrEqual(SEA_AREA.minZ + BOAT_SIM.radiusM);
  });

  it("routes round the castle island instead of through it", () => {
    const from = { x: CASTLE.position.x - 90, z: CASTLE.position.z };
    const to = { x: CASTLE.position.x + 90, z: CASTLE.position.z };
    const route = planRoute(from, to, SEA, {
      clearanceM: BOAT_SIM.radiusM + AUTOPILOT.detourMarginM,
      maxDetours: AUTOPILOT.maxDetours,
      maxWaypoints: AUTOPILOT.maxWaypoints,
    });
    expect(route.length).toBeGreaterThan(1);
    expect(route.length).toBeLessThanOrEqual(AUTOPILOT.maxWaypoints);
    expect(route[route.length - 1]).toEqual(to);
  });

  it("asks for nothing while it has no target, and leaves the input zeroed", () => {
    const pilot = createAutopilot();
    const asked = createVehicleInput();
    asked.throttle = 1;
    expect(autopilotInput(pilot, { x: 0, z: 0, yaw: 0, speed: 0 }, asked, BOAT_SIM)).toBe(false);
    expect(asked.throttle).toBe(0);
  });

  it("does not allocate: asking for the input again and again gives the same object", () => {
    const pilot = createAutopilot();
    const state = { x: 0, z: 0, yaw: 0, speed: 0 };
    driveTo(pilot, state, { x: 100, z: 0 }, SEA, { radiusM: BOAT_SIM.radiusM });
    const asked = createVehicleInput();
    const route = pilot.route;
    for (let i = 0; i < 10; i += 1) {
      autopilotInput(pilot, state, asked, BOAT_SIM);
      stepVehicle(state, asked, DT, BOAT_SIM, SEA);
    }
    expect(pilot.route).toBe(route);
    expect(asked.throttle).toBeGreaterThan(0);
  });
});

describe("the way back to the mooring", () => {
  it.each(RETURN_STARTS)("gets there within the timeout from %o", (start) => {
    const boat = boatAt(start.x, start.z, 1);
    boat.state.speed = BOAT_SIM.maxSpeedMps / 2;
    returnVehicle(boat);
    const seconds = runUntil(boat, "returning", BOAT_RETURN.timeoutS + 5, () => hasReturned(boat));
    expect(seconds, `from ${start.x}, ${start.z}`).toBeLessThanOrEqual(BOAT_RETURN.timeoutS);
    expect(distanceToDock(boat)).toBeLessThanOrEqual(BOAT_RETURN.arriveM);
  });

  it.each(FAR_STARTS)("gets there on its own from %o, if later than the timeout", (start) => {
    const boat = boatAt(start.x, start.z, 1);
    returnVehicle(boat);
    const limit = BOAT_RETURN.timeoutS * FAR_TIMEOUT_FACTOR;
    const seconds = runUntil(boat, "returning", limit, () => hasReturned(boat));
    expect(seconds, `from ${start.x}, ${start.z}`).toBeLessThan(limit);
  });

  it("is at the mooring and moored once it is put there at rest", () => {
    const boat = boatAt(BOAT_DOCK.x + 30, BOAT_DOCK.z + 30);
    expect(isDocked(boat)).toBe(false);
    dockBoat(boat);
    expect(isDocked(boat)).toBe(true);
    expect(distanceToDock(boat)).toBe(0);
  });

  it("clears the wake when the boat is put back at its mooring (it was not sailed there)", () => {
    const boat = boatAt(100, 100);
    for (let i = 0; i < 10; i += 1) pushTrail(boat.trail, 100 + i, 100, BOAT_WAKE.spacingM);
    expect(boat.trail.count).toBeGreaterThan(1);
    dockBoat(boat);
    expect(boat.trail.count).toBe(0);
  });

  it("leaves a boat that is idle where it is", () => {
    const boat = boatAt(100, 100);
    boat.state.speed = 3;
    stepDriven(boat, "idle", DT);
    expect(boat.state).toMatchObject({ x: 100, z: 100, speed: 3 });
  });
});

describe("driving into the pier", () => {
  it("keeps its heading and its heel in check when it drives straight into the deck", () => {
    const boat = boatAt(44, 30, 0);
    boat.state.speed = BOAT_SIM.maxSpeedMps;
    // The pier's deck lies due south: the autopilot's route points straight at it.
    boat.pilot.route = [{ x: 44, z: 100 }];
    boat.pilot.next = 0;
    boat.pilot.active = true;
    let hit = false;
    for (let i = 0; i < 20 * FPS; i += 1) {
      const before = boat.state.yaw;
      stepDriven(boat, "driving", DT);
      expect(Math.abs(boat.state.yaw - before)).toBeLessThan(0.05);
      expect(Math.abs(boat.yawRate)).toBeLessThanOrEqual(BOAT_SIM.maxTurnRateRadS + 1e-9);
      if (boat.state.speed === 0 && boat.state.z > 50) hit = true;
    }
    expect(hit).toBe(true);
  });
});

describe("driving with the keys", () => {
  it("takes the wheel from the autopilot and heads where the keys point (up is north)", () => {
    const boat = boatAt(100, 100);
    steerVehicleTo(boat, 200, 100);
    boat.control.forward = 1;
    runUntil(boat, "driving", 8, () => false);
    expect(boat.pilot.active).toBe(false);
    expect(boat.state.z).toBeLessThan(100);
    expect(boat.state.speed).toBeGreaterThan(0);
  });

  it("lets the boat coast to rest once the keys are let go", () => {
    const boat = boatAt(100, 100);
    boat.control.forward = 1;
    runUntil(boat, "driving", 4, () => false);
    boat.control.forward = 0;
    runUntil(boat, "driving", 10, () => boat.state.speed === 0);
    expect(boat.state.speed).toBe(0);
  });
});
