import { Object3D } from "three";
import { describe, expect, it } from "vitest";

import { ANIMALS } from "@/config/animals";
import { CHARACTER } from "@/config/character";
import { BOAT_DOCK, BOAT_RETURN, PIER_BOAT } from "@/config/pier";
import { DISTRICTS } from "@/config/districts";
import { BALLOON_SPOT } from "@/config/lunapark/balloonStall";
import type { RideId } from "@/config/lunapark/names";
import { RIDES, RIDE_SIM } from "@/config/lunapark/rides";
import { PARK_MOTION, SEESAW, SEESAW_REST_TILT } from "@/config/park";
import { PETTING, SEATING, SIT_HIP_HEIGHT_M } from "@/config/squareLife";
import { ALL_USABLES, FAIR_WAIT_TEXT, RIDE_REFUSED_TEXT } from "@/config/usables";
import { SPAWN_POINT } from "@/config/world";

import { createBrain } from "../animals/animalBrain";
import {
  createPlayerSim,
  leaveApparatus,
  placePlayer,
  requestMove,
  type PlayerSim,
} from "../character/playerSim";
import { rideAngle, rideStoppedForRider } from "../rides/rideRuntime";
import { stepFollower } from "../movement/follower";
import { getWorldGrid } from "../navigation/worldGrid";
import { distanceToDock, isDocked, stepDriven } from "../vehicles/vehicleRuntime";
import { driveVehicleTo, vehicleModeOf } from "./driving";
import {
  createSquareLife,
  petStandPoint,
  rideModeOf,
  seesawTilt,
  squareClickVolumes,
  standUp,
  stepActivity,
  stepRides,
  swingAngle,
  targetPoint,
  visit,
  type SquareLife,
} from "./squareLife";

const DT = 1 / 30;
const WALK_LIMIT_S = 40;

function freshSquare(): { sim: PlayerSim; life: SquareLife } {
  const sim = createPlayerSim(SPAWN_POINT, CHARACTER.spawnYawDeg);
  const life = createSquareLife();
  const [cat] = ANIMALS;
  if (!cat) throw new Error("no animals");
  life.animals.set(cat.id, createBrain(cat));
  return { sim, life };
}

/** Walk the character and step the activity until it is no longer heading somewhere. */
function walkUntilThere(sim: PlayerSim, life: SquareLife, reduced = false): void {
  for (let t = 0; t < WALK_LIMIT_S; t += DT) {
    stepActivity(sim, life, DT, reduced);
    if (sim.activity.kind !== "heading") return;
    stepFollower(sim.follower, DT);
  }
}

describe("square click volumes", () => {
  it("has one per seat, per gym station, per apparatus, per animal and the boat, each naming its target", () => {
    const { life } = freshSquare();
    const volumes = squareClickVolumes(life);
    expect(volumes).toHaveLength(
      life.seats.length + life.stations.length + life.apparatus.size + life.animals.size + 1,
    );
    // The boat's volume follows the boat and names the vehicle.
    expect(volumes.at(-1)).toMatchObject({ target: { kind: "vehicle", vehicleId: PIER_BOAT.id } });
    expect(life.seats.some((seat) => seat.kind === "bench")).toBe(true);
    expect(life.seats.some((seat) => seat.kind === "swing")).toBe(true);
    expect(life.seats.some((seat) => seat.kind === "seesaw")).toBe(true);
    for (const volume of volumes) {
      expect(volume.kind === "cylinder" && volume.target !== undefined).toBe(true);
    }
  });
});

describe("sitting", () => {
  it.each(["bench", "swing", "seesaw"] as const)(
    "on a %s: walks there, sits, and a new walk stands up",
    (kind) => {
      const { sim, life } = freshSquare();
      const seat = life.seats.find((candidate) => candidate.kind === kind);
      if (!seat) throw new Error(`no ${kind}`);
      const pivot = new Object3D();
      if (seat.ride) life.pivots.set(seat.id, pivot);

      expect(visit(sim, life, { kind: "seat", seatId: seat.id }, getWorldGrid(), false)).toBe(true);
      walkUntilThere(sim, life);
      expect(sim.activity).toMatchObject({ kind: "seated", seatId: seat.id });
      expect(sim.mount).not.toBeNull();
      // Once the body has slid onto it, the hips rest on the seat.
      for (let t = 0; t <= SEATING.sitDownS; t += DT) stepActivity(sim, life, DT, false);
      const hips = (sim.mount?.position.y ?? 0) + SIT_HIP_HEIGHT_M * CHARACTER.scale;
      if (!seat.ride) expect(hips).toBeCloseTo(seat.seatHeightM);
      if (seat.ride) expect(pivot.userData.occupied).toBe(true);

      requestMove(sim, getWorldGrid(), { x: SPAWN_POINT.x, z: SPAWN_POINT.z });
      stepActivity(sim, life, DT, false);
      expect(sim.activity.kind).toBe("none");
      expect(sim.mount).toBeNull();
      if (seat.ride) expect(pivot.userData.occupied).toBe(false);
    },
  );

  it("a swing builds up to its arc, and stays still under reduced motion", () => {
    const { amplitudeDeg, periodS, buildUpS } = SEATING.ride;
    expect(swingAngle(0, false)).toBe(0);
    const peak = Math.max(
      ...Array.from({ length: 100 }, (_, i) =>
        Math.abs(swingAngle(buildUpS + (i / 100) * periodS, false)),
      ),
    );
    expect(peak).toBeCloseTo((amplitudeDeg * Math.PI) / 180, 2);
    expect(swingAngle(buildUpS + periodS / 4, true)).toBe(0);
  });
});

describe("petting", () => {
  it("walks next to the animal (which waits), pets it, then the animal follows", () => {
    const { sim, life } = freshSquare();
    const [brain] = life.animals.values();
    if (!brain) throw new Error("no animal");
    expect(visit(sim, life, { kind: "animal", animalId: brain.id }, getWorldGrid(), false)).toBe(
      true,
    );
    expect(brain.held).toBe(true);
    walkUntilThere(sim, life);
    expect(sim.activity).toMatchObject({ kind: "petting", animalId: brain.id });
    expect(life.heart?.animalId).toBe(brain.id);
    for (let t = 0; t <= PETTING.seconds + DT; t += DT) stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("none");
    expect(brain.held).toBe(false);
    expect(brain.activity).toBe("follow");
  });

  it("a click elsewhere on the way lets the animal go again, without following", () => {
    const { sim, life } = freshSquare();
    const [brain] = life.animals.values();
    if (!brain) throw new Error("no animal");
    visit(sim, life, { kind: "animal", animalId: brain.id }, getWorldGrid(), false);
    requestMove(sim, getWorldGrid(), { x: SPAWN_POINT.x + 2, z: SPAWN_POINT.z });
    stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("none");
    expect(brain.held).toBe(false);
    expect(brain.activity).not.toBe("follow");
  });

  it("stands a little away from the animal, on the side it comes from", () => {
    const point = petStandPoint({ x: 0, z: 0 }, { x: 10, z: 0 });
    expect(point.x).toBeCloseTo(PETTING.standOffM);
    expect(point.z).toBeCloseTo(0);
  });

  it("under reduced motion the character is placed at once and still pets", () => {
    const { sim, life } = freshSquare();
    const [brain] = life.animals.values();
    if (!brain) throw new Error("no animal");
    visit(sim, life, { kind: "animal", animalId: brain.id }, getWorldGrid(), true);
    walkUntilThere(sim, life, true);
    expect(sim.activity.kind).toBe("petting");
  });
});

describe("ending an activity", () => {
  it("a jump of the character (a door, reduced motion) stands it up too", () => {
    const { sim, life } = freshSquare();
    const bench = life.seats.find((seat) => seat.kind === "bench");
    if (!bench) throw new Error("no bench");
    visit(sim, life, { kind: "seat", seatId: bench.id }, getWorldGrid(), true);
    walkUntilThere(sim, life, true);
    expect(sim.activity.kind).toBe("seated");
    placePlayer(sim, { x: SPAWN_POINT.x, z: SPAWN_POINT.z }, 0);
    stepActivity(sim, life, DT, true);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
  });

  it("petting cut short lets the animal go without following", () => {
    const { sim, life } = freshSquare();
    const [brain] = life.animals.values();
    if (!brain) throw new Error("no animal");
    visit(sim, life, { kind: "animal", animalId: brain.id }, getWorldGrid(), true);
    walkUntilThere(sim, life, true);
    expect(sim.activity.kind).toBe("petting");
    requestMove(sim, getWorldGrid(), { x: SPAWN_POINT.x + 3, z: SPAWN_POINT.z });
    stepActivity(sim, life, DT, false);
    expect(brain.held).toBe(false);
    expect(brain.activity).not.toBe("follow");
  });

  it("a visit to a target that is not there walks nowhere", () => {
    const { sim, life } = freshSquare();
    const moves = sim.moveVersion;
    expect(visit(sim, life, { kind: "seat", seatId: "bench:missing" }, getWorldGrid(), false)).toBe(
      false,
    );
    expect(
      visit(sim, life, { kind: "animal", animalId: "cat:missing" }, getWorldGrid(), false),
    ).toBe(false);
    expect(sim.moveVersion).toBe(moves);
    expect(sim.activity.kind).toBe("none");
  });
});

describe("seesaw", () => {
  it("starts at its rest tilt, rocks to the other side and settles to a smaller rock; still when reduced", () => {
    expect(seesawTilt(0, false)).toBeCloseTo(SEESAW_REST_TILT, 9);
    const { periodS, ridePeakShare } = PARK_MOTION.seesaw;
    const samples = Array.from({ length: 200 }, (_, i) => seesawTilt((i / 200) * periodS, false));
    for (const tilt of samples) expect(Math.abs(tilt)).toBeLessThanOrEqual(SEESAW_REST_TILT + 1e-9);
    expect(Math.min(...samples)).toBeLessThan(-ridePeakShare * SEESAW_REST_TILT);
    const settled = Array.from({ length: 200 }, (_, i) =>
      seesawTilt((4 + i / 200) * periodS, false),
    );
    expect(Math.max(...settled.map(Math.abs))).toBeCloseTo(ridePeakShare * SEESAW_REST_TILT, 2);
    expect(seesawTilt(PARK_MOTION.seesaw.periodS / 2, true)).toBeCloseTo(SEESAW_REST_TILT, 9);
  });

  it("carries a rider: the plank turns while it rides, and the body follows its end", () => {
    const { sim, life } = freshSquare();
    const seat = life.seats.find((candidate) => candidate.id === "seesaw:1");
    if (!seat) throw new Error("no seesaw seat");
    const pivot = new Object3D();
    pivot.position.set(seat.ground.x - (seat.ride?.offset.x ?? 0), 0.45, seat.ground.z);
    life.pivots.set(seat.id, pivot);
    visit(sim, life, { kind: "seat", seatId: seat.id }, getWorldGrid(), false);
    walkUntilThere(sim, life);
    expect(sim.activity).toMatchObject({ kind: "seated", seatId: seat.id, posture: "seesaw" });
    const tilts = new Set<number>();
    const heights: number[] = [];
    for (let t = 0; t < PARK_MOTION.seesaw.periodS; t += DT) {
      stepActivity(sim, life, DT, false);
      tilts.add(Math.round(pivot.rotation.z * 1000));
      heights.push(sim.mount?.position.y ?? 0);
    }
    expect(tilts.size).toBeGreaterThan(10);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.3);
    expect(pivot.userData.occupied).toBe(true);
  });

  it.each(["seesaw:0", "seesaw:1"])(
    "the rider of %s keeps its soles above the ground once seated",
    (seatId) => {
      const { sim, life } = freshSquare();
      const seat = life.seats.find((candidate) => candidate.id === seatId);
      if (!seat?.ride) throw new Error("no seesaw seat");
      const pivot = new Object3D();
      // The plank's pivot: the seat's ground point less its offset along the plank (yaw 0).
      pivot.position.set(seat.ground.x - seat.ride.offset.x, SEESAW.pivotHeight, seat.ground.z);
      life.pivots.set(seat.id, pivot);
      visit(sim, life, { kind: "seat", seatId }, getWorldGrid(), false);
      walkUntilThere(sim, life);
      let lowest = Infinity;
      for (let t = 0; t < PARK_MOTION.seesaw.periodS * 3; t += DT) {
        stepActivity(sim, life, DT, false);
        // While it sits down the body slides there from where it stood.
        if (t > SEATING.sitDownS) lowest = Math.min(lowest, sim.mount?.position.y ?? Infinity);
      }
      // The root of a seated body is the soles' level (its hips sit on the seat).
      expect(lowest).toBeGreaterThanOrEqual(0);
    },
  );

  it("a sitter on the far end faces the middle of the plank and is walked to from outside it", () => {
    const { life } = freshSquare();
    const west = life.seats.find((seat) => seat.id === "seesaw:0");
    const east = life.seats.find((seat) => seat.id === "seesaw:1");
    if (!west || !east) throw new Error("no seesaw seats");
    expect(west.ground.x).toBeLessThan(east.ground.x);
    expect(west.approach.x).toBeLessThan(west.ground.x);
    expect(east.approach.x).toBeGreaterThan(east.ground.x);
    // East faces west (yaw -90 turns +z towards -x).
    expect(Math.sin((east.yawDeg * Math.PI) / 180)).toBeCloseTo(-1, 9);
    expect(Math.sin((west.yawDeg * Math.PI) / 180)).toBeCloseTo(1, 9);
  });
});

describe("using an apparatus (docs/adr/0019, 12C)", () => {
  const slideTarget = { kind: "apparatus", apparatusId: "slide" } as const;

  function startSlide(reduced = false) {
    const { sim, life } = freshSquare();
    expect(visit(sim, life, slideTarget, getWorldGrid(), reduced)).toBe(true);
    walkUntilThere(sim, life, reduced);
    return { sim, life };
  }

  it("walks to the start of the route and follows it, lifted off the ground", () => {
    const { sim, life } = startSlide();
    expect(sim.activity).toMatchObject({ kind: "using", apparatusId: "slide" });
    expect(sim.mount).not.toBeNull();
    const postures = new Set<string>();
    let highest = 0;
    for (let t = 0; t < 40 && sim.activity.kind === "using"; t += DT) {
      stepActivity(sim, life, DT, false);
      if (sim.activity.kind === "using") postures.add(sim.activity.posture);
      highest = Math.max(highest, sim.mount?.position.y ?? 0);
      // The follower (and so the camera) stays on the body\u0027s ground track.
      if (sim.mount && sim.activity.kind === "using") {
        expect(sim.follower.x).toBeCloseTo(sim.mount.position.x, 0);
      }
    }
    expect([...postures]).toEqual(expect.arrayContaining(["climb", "slide"]));
    expect(highest).toBeGreaterThan(2);
  });

  it("ends standing at the exit, with the activity over and a completed route recorded", () => {
    const { sim, life } = startSlide();
    for (let t = 0; t < 40 && sim.activity.kind === "using"; t += DT)
      stepActivity(sim, life, DT, false);
    const runtime = life.apparatus.get("slide");
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    expect(sim.follower.x).toBeCloseTo(runtime?.exit.x ?? NaN, 6);
    expect(sim.follower.z).toBeCloseTo(runtime?.exit.z ?? NaN, 6);
    expect(life.completed).toEqual({ apparatusId: "slide", count: 1 });
  });

  it("is placed at the exit at once under reduced motion", () => {
    const { sim, life } = startSlide(true);
    const runtime = life.apparatus.get("slide");
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    expect(sim.follower.x).toBeCloseTo(runtime?.exit.x ?? NaN, 6);
    expect(life.completed?.count).toBe(1);
  });

  it("ends at the exit at once when reduced motion is asked for half way", () => {
    const { sim, life } = startSlide();
    for (let t = 0; t < 1; t += DT) stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("using");
    stepActivity(sim, life, DT, true);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    expect(sim.follower.x).toBeCloseTo(life.apparatus.get("slide")?.exit.x ?? NaN, 6);
    expect(life.completed?.count).toBe(1);
  });

  it("a walk started elsewhere breaks it off and the body stays on that walk", () => {
    const { sim, life } = startSlide();
    for (let t = 0; t < 2; t += DT) stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("using");
    requestMove(sim, getWorldGrid(), { x: SPAWN_POINT.x, z: SPAWN_POINT.z });
    const onWalk = { x: sim.follower.x, z: sim.follower.z };
    stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    expect(life.completed).toBeNull();
    // Not moved to the exit: that would tear the follower off its new path.
    expect(sim.follower.x).toBeCloseTo(onWalk.x, 6);
    expect(sim.follower.z).toBeCloseTo(onWalk.z, 6);
  });

  it("a jump elsewhere (the return to a door) is not undone by the end of the route", () => {
    const { sim, life } = startSlide();
    for (let t = 0; t < 2; t += DT) stepActivity(sim, life, DT, false);
    placePlayer(sim, { x: SPAWN_POINT.x, z: SPAWN_POINT.z }, 0);
    stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("none");
    expect(sim.follower.x).toBeCloseTo(SPAWN_POINT.x, 6);
    expect(sim.follower.z).toBeCloseTo(SPAWN_POINT.z, 6);
  });

  it("leaving it before a walk from the bar puts the body at the exit (no life needed)", () => {
    const { sim, life } = startSlide();
    for (let t = 0; t < 2; t += DT) stepActivity(sim, life, DT, false);
    leaveApparatus(sim);
    const runtime = life.apparatus.get("slide");
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    expect(sim.follower.x).toBeCloseTo(runtime?.exit.x ?? NaN, 6);
    expect(sim.follower.z).toBeCloseTo(runtime?.exit.z ?? NaN, 6);
  });

  it("standing up (the Kalk button) from a seat or an apparatus ends it where the character stood or the route ends", () => {
    const { sim, life } = startSlide();
    for (let t = 0; t < 2; t += DT) stepActivity(sim, life, DT, false);
    standUp(sim, life, false);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    const runtime = life.apparatus.get("slide");
    expect(sim.follower.x).toBeCloseTo(runtime?.exit.x ?? NaN, 6);

    const bench = life.seats.find((seat) => seat.id.startsWith("park-bench:"));
    if (!bench) throw new Error("no park bench");
    visit(sim, life, { kind: "seat", seatId: bench.id }, getWorldGrid(), false);
    walkUntilThere(sim, life);
    expect(sim.activity.kind).toBe("seated");
    const from = sim.activity.kind === "seated" ? sim.activity.from : null;
    standUp(sim, life, false);
    expect(sim.activity.kind).toBe("none");
    expect(sim.follower.x).toBeCloseTo(from?.x ?? NaN, 6);
  });

  it("both apparatus can be started: the monkey bars hang along their rungs", () => {
    const { sim, life } = freshSquare();
    visit(sim, life, { kind: "apparatus", apparatusId: "monkey-bars" }, getWorldGrid(), false);
    walkUntilThere(sim, life);
    expect(sim.activity).toMatchObject({ kind: "using", apparatusId: "monkey-bars" });
    const postures = new Set<string>();
    for (let t = 0; t < 60 && sim.activity.kind === "using"; t += DT) {
      stepActivity(sim, life, DT, false);
      if (sim.activity.kind === "using") postures.add(sim.activity.posture);
    }
    expect([...postures]).toEqual(expect.arrayContaining(["climb", "hang"]));
    expect(life.completed?.apparatusId).toBe("monkey-bars");
  });
});

describe("the Aletler list (docs/adr/0019, 12C)", () => {
  it("names only seats and apparatus that exist, each once", () => {
    const life = createSquareLife();
    for (const usable of ALL_USABLES) {
      expect(targetPoint(life, usable.target), usable.id).not.toBeNull();
    }
    expect(new Set(ALL_USABLES.map((usable) => usable.id)).size).toBe(ALL_USABLES.length);
  });

  it("walks to every one of them from the spawn point", () => {
    for (const usable of ALL_USABLES) {
      const { sim, life } = freshSquare();
      // A ride that needs its motion is refused under reduced motion (the next test).
      const reduced = !(
        usable.target.kind === "ride" && RIDES[usable.target.rideId].needsMotion === true
      );
      expect(visit(sim, life, usable.target, getWorldGrid(), reduced), usable.id).toBe(true);
    }
  });

  it("refuses the roller coaster under reduced motion, says why, and leaves the rest as it was", () => {
    const { sim, life } = freshSquare();
    const target = { kind: "ride", rideId: "coaster" } as const;
    expect(visit(sim, life, target, getWorldGrid(), true)).toBe(false);
    expect(sim.activity.kind).toBe("none");
    expect(life.notice).toEqual({ text: RIDE_REFUSED_TEXT.coaster, count: 1 });
    visit(sim, life, target, getWorldGrid(), true);
    expect(life.notice?.count).toBe(2);
    // The setting is turned on on the way: the character does not board.
    visit(sim, life, target, getWorldGrid(), false);
    expect(sim.activity.kind).toBe("heading");
    sim.follower.moving = false;
    sim.follower.x = RIDES.coaster.boarding.x;
    sim.follower.z = RIDES.coaster.boarding.z;
    stepActivity(sim, life, DT, true);
    expect(sim.activity.kind).toBe("none");
    expect(life.notice?.count).toBe(3);
  });
});

describe("the balloon stall (stage 18)", () => {
  const target = { kind: "game", gameId: "balloon" } as const;

  it.each([false, true])(
    "stands at the stall, facing the board (reduced motion: %s)",
    (reduced) => {
      const { sim, life } = freshSquare();
      placePlayer(sim, DISTRICTS.lunapark.arrival, 0);
      expect(visit(sim, life, target, getWorldGrid(), reduced)).toBe(true);
      walkUntilThere(sim, life, reduced);
      expect(sim.activity).toMatchObject({ kind: "playing", gameId: "balloon" });
      expect(sim.follower.x).toBeCloseTo(BALLOON_SPOT.x, 1);
      expect(sim.follower.z).toBeCloseTo(BALLOON_SPOT.z, 1);
      expect(sim.follower.yaw).toBe(BALLOON_SPOT.yaw);
    },
  );

  it("is left by standing up or by walking off, where the character stands", () => {
    for (const leave of ["stand", "walk"] as const) {
      const { sim, life } = freshSquare();
      visit(sim, life, target, getWorldGrid(), true);
      walkUntilThere(sim, life, true);
      if (leave === "stand") standUp(sim, life, true);
      else requestMove(sim, getWorldGrid(), DISTRICTS.lunapark.arrival);
      stepActivity(sim, life, DT, false);
      expect(sim.activity.kind, leave).toBe("none");
      expect(sim.follower.x, leave).toBeCloseTo(BALLOON_SPOT.x, 0);
    }
  });
});

describe("driving the boat (stage 12E)", () => {
  const { boarding, dockRadiusM, mooredM } = BOAT_DOCK;
  /** Out at sea, farther from the mooring than the dock radius and clear of the pier. */
  const FAR = { x: BOAT_DOCK.x + 60, z: BOAT_DOCK.z + 40 };

  /** The character at the boarding point steps aboard (reduced motion: at once, seated). */
  function boarded(reduced: boolean): { sim: PlayerSim; life: SquareLife } {
    const { sim, life } = freshSquare();
    placePlayer(sim, boarding, 0);
    const target = { kind: "vehicle", vehicleId: PIER_BOAT.id } as const;
    expect(visit(sim, life, target, getWorldGrid(), reduced)).toBe(true);
    walkUntilThere(sim, life, reduced);
    expect(sim.activity.kind).toBe("driving");
    return { sim, life };
  }

  function drivingOf(sim: PlayerSim) {
    if (sim.activity.kind !== "driving") throw new Error("not driving");
    return sim.activity;
  }

  function atBoardingPoint(sim: PlayerSim): void {
    expect(sim.follower.x).toBeCloseTo(boarding.x, 6);
    expect(sim.follower.z).toBeCloseTo(boarding.z, 6);
  }

  /** The boat is somewhere out at sea, at rest. */
  function sailTo(life: SquareLife, at: { x: number; z: number }): void {
    life.boat.state.x = at.x;
    life.boat.state.z = at.z;
  }

  function settle(sim: PlayerSim, life: SquareLife): void {
    for (let t = 0; t <= SEATING.sitDownS + DT; t += DT) stepActivity(sim, life, DT, false);
  }

  /** Steps the boat and the character's ride together, as the frame loops do, until it is over. */
  function runUntilOver(sim: PlayerSim, life: SquareLife, limitS: number): number {
    let seconds = 0;
    while (sim.activity.kind === "driving" && seconds < limitS) {
      stepDriven(life.boat, vehicleModeOf(sim, "boat"), DT);
      stepActivity(sim, life, DT, false);
      seconds += DT;
    }
    return seconds;
  }

  it("steps aboard: the boat at its mooring, the character on it, seated after sitDownS", () => {
    const { sim, life } = boarded(false);
    expect(drivingOf(sim)).toMatchObject({
      vehicleId: PIER_BOAT.id,
      phase: "boarding",
      resumed: false,
    });
    expect(isDocked(life.boat)).toBe(true);
    expect(sim.mount).not.toBeNull();
    expect(vehicleModeOf(sim, "boat")).toBe("idle");
    settle(sim, life);
    expect(drivingOf(sim).phase).toBe("driving");
    expect(vehicleModeOf(sim, "boat")).toBe("driving");
  });

  it("is seated at once under reduced motion", () => {
    const { sim } = boarded(true);
    expect(drivingOf(sim).phase).toBe("driving");
  });

  it("takes its seat at once when reduced motion is asked for while it boards", () => {
    const { sim, life } = boarded(false);
    stepActivity(sim, life, DT, true);
    expect(drivingOf(sim).phase).toBe("driving");
  });

  it("gets off at once when reduced motion is asked for on the way back", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    standUp(sim, life, false);
    expect(drivingOf(sim).phase).toBe("returning");
    stepActivity(sim, life, DT, true);
    expect(sim.activity.kind).toBe("none");
    expect(isDocked(life.boat)).toBe(true);
    atBoardingPoint(sim);
  });

  it("tells the boat's driver how to run it by the phase", () => {
    expect(vehicleModeOf(freshSquare().sim, "boat")).toBe("idle");
    const { sim } = boarded(false);
    const activity = drivingOf(sim);
    expect(vehicleModeOf(sim, "boat")).toBe("idle");
    activity.phase = "driving";
    expect(vehicleModeOf(sim, "boat")).toBe("driving");
    activity.phase = "returning";
    expect(vehicleModeOf(sim, "boat")).toBe("returning");
  });

  it("is steered to a point on the water, but not while it settles onto the seat", () => {
    const { sim, life } = boarded(false);
    expect(driveVehicleTo(sim, life, FAR.x, FAR.z)).toBe(false);
    expect(life.boat.pilot.active).toBe(false);
    settle(sim, life);
    expect(driveVehicleTo(sim, life, FAR.x, FAR.z)).toBe(true);
    expect(life.boat.pilot.active).toBe(true);
    const idle = freshSquare();
    expect(driveVehicleTo(idle.sim, idle.life, FAR.x, FAR.z)).toBe(false);
  });

  it("gets off at once near the mooring, the boat moored and the character at the boarding point", () => {
    const { sim, life } = boarded(true);
    sailTo(life, { x: BOAT_DOCK.x + dockRadiusM - 1, z: BOAT_DOCK.z });
    life.boat.state.speed = 3;
    standUp(sim, life, false);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    expect(isDocked(life.boat)).toBe(true);
    atBoardingPoint(sim);
  });

  it("sails back first from far out, then gets off at the boarding point", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    standUp(sim, life, false);
    expect(drivingOf(sim).phase).toBe("returning");
    expect(vehicleModeOf(sim, "boat")).toBe("returning");
    expect(life.boat.pilot.active).toBe(true);
    // Still on the boat, away from the pier.
    expect(distanceToDock(life.boat)).toBeGreaterThan(dockRadiusM);
    const seconds = runUntilOver(sim, life, BOAT_RETURN.timeoutS + 5);
    expect(seconds).toBeLessThanOrEqual(BOAT_RETURN.timeoutS + DT);
    expect(sim.activity.kind).toBe("none");
    expect(isDocked(life.boat)).toBe(true);
    expect(distanceToDock(life.boat)).toBeLessThanOrEqual(mooredM);
    atBoardingPoint(sim);
  });

  it("gets off at once from far out under reduced motion (nothing is animated)", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    standUp(sim, life, true);
    expect(sim.activity.kind).toBe("none");
    expect(isDocked(life.boat)).toBe(true);
    atBoardingPoint(sim);
  });

  it("gets off at once when asked again on the way back", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    standUp(sim, life, false);
    expect(drivingOf(sim).phase).toBe("returning");
    standUp(sim, life, false);
    expect(sim.activity.kind).toBe("none");
    expect(isDocked(life.boat)).toBe(true);
    atBoardingPoint(sim);
  });

  it("puts the boat at its mooring itself when the way back takes longer than the timeout", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    standUp(sim, life, false);
    // The boat is not stepped: it never gets anywhere.
    for (let t = 0; t < BOAT_RETURN.timeoutS - 1; t += 1) stepActivity(sim, life, 1, false);
    expect(drivingOf(sim).phase).toBe("returning");
    stepActivity(sim, life, 2, false);
    expect(sim.activity.kind).toBe("none");
    expect(isDocked(life.boat)).toBe(true);
    atBoardingPoint(sim);
  });

  it("goes back to the wheel when a click on the water breaks the way back off", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    standUp(sim, life, false);
    expect(driveVehicleTo(sim, life, FAR.x + 10, FAR.z)).toBe(true);
    expect(drivingOf(sim)).toMatchObject({ phase: "driving", resumed: true });
    expect(vehicleModeOf(sim, "boat")).toBe("driving");
    expect(life.boat.pilot.boost).toBe(false);
  });

  it("goes back to the wheel when a key is held on the way back", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    standUp(sim, life, false);
    stepActivity(sim, life, DT, false);
    expect(drivingOf(sim).phase).toBe("returning");
    life.boat.control.forward = 1;
    stepActivity(sim, life, DT, false);
    expect(drivingOf(sim)).toMatchObject({ phase: "driving", resumed: true });
    // The ride is over only when the visitor asks again; the keys, not the autopilot, drive.
    for (let i = 0; i < 60; i += 1) {
      stepDriven(life.boat, vehicleModeOf(sim, "boat"), DT);
      stepActivity(sim, life, DT, false);
    }
    expect(sim.activity.kind).toBe("driving");
    expect(life.boat.pilot.active).toBe(false);
  });

  it("is over when the character is moved elsewhere: the boat is moored, the character stays", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    requestMove(sim, getWorldGrid(), { x: SPAWN_POINT.x, z: SPAWN_POINT.z });
    const { x, z } = sim.follower;
    stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("none");
    expect(isDocked(life.boat)).toBe(true);
    expect(sim.follower.x).toBe(x);
    expect(sim.follower.z).toBe(z);
  });

  it("leaves the character at the boarding point when a link or a district takes it off the boat", () => {
    const { sim, life } = boarded(true);
    sailTo(life, FAR);
    leaveApparatus(sim);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    atBoardingPoint(sim);
    expect(sim.follower.speed).toBe(0);
    // The boat itself is moored by its driver once nobody drives it (`dockBoat`).
    expect(life.boat.state.x).toBe(FAR.x);
  });

  it("shows the boat as a click volume only while its pivot is seen", () => {
    const { life } = freshSquare();
    const pivot = new Object3D();
    life.boat.pivot = pivot;
    const hasBoat = () =>
      squareClickVolumes(life).some(
        (volume) => volume.kind === "cylinder" && volume.target?.kind === "vehicle",
      );
    expect(hasBoat()).toBe(true);
    pivot.visible = false;
    expect(hasBoat()).toBe(false);
  });
});

describe("riding the fun fair's rides (stage 12F)", () => {
  /** The longest the tests wait for a ride to bring a slot to the entrance (the wheel's worst stop is about 16 s). */
  const RIDE_LIMIT_S = 60;
  /** How long a ride is let to run before its motion is looked at. */
  const RUN_S = 5;

  /** One frame as the frame loops run it: the rides step first, then the activity (`FRAME_PRIORITY`). */
  function frame(sim: PlayerSim, life: SquareLife, reduced: boolean): void {
    stepRides(sim, life, DT, reduced);
    stepActivity(sim, life, DT, reduced);
    if (sim.activity.kind === "heading") stepFollower(sim.follower, DT);
  }

  function frames(sim: PlayerSim, life: SquareLife, seconds: number, reduced = false): void {
    for (let t = 0; t < seconds; t += DT) frame(sim, life, reduced);
  }

  /** Runs frames until `done` holds or the limit is over; returns the seconds it took. */
  function runUntil(
    sim: PlayerSim,
    life: SquareLife,
    done: () => boolean,
    reduced = false,
    limitS = RIDE_LIMIT_S,
  ): number {
    let seconds = 0;
    while (!done() && seconds < limitS) {
      frame(sim, life, reduced);
      seconds += DT;
    }
    return seconds;
  }

  function ridingOf(sim: PlayerSim) {
    if (sim.activity.kind !== "riding") throw new Error("not riding");
    return sim.activity;
  }

  function phaseOf(sim: PlayerSim): string {
    return sim.activity.kind === "riding" ? sim.activity.phase : sim.activity.kind;
  }

  function atBoardingPoint(sim: PlayerSim, rideId: RideId): void {
    const { boarding } = RIDES[rideId];
    expect(sim.follower.x).toBeCloseTo(boarding.x, 6);
    expect(sim.follower.z).toBeCloseTo(boarding.z, 6);
  }

  /** The character is at the ride's boarding point and has asked to board it. */
  function startedAt(rideId: RideId, reduced = false): { sim: PlayerSim; life: SquareLife } {
    const { sim, life } = freshSquare();
    const { boarding } = RIDES[rideId];
    placePlayer(sim, boarding, 0);
    expect(visit(sim, life, { kind: "ride", rideId }, getWorldGrid(), reduced)).toBe(true);
    // It stands at the entrance already: it arrives and starts riding.
    frame(sim, life, reduced);
    expect(sim.activity.kind).toBe("riding");
    return { sim, life };
  }

  /** Boarded and running. */
  function riding(rideId: RideId, reduced = false): { sim: PlayerSim; life: SquareLife } {
    const started = startedAt(rideId, reduced);
    runUntil(started.sim, started.life, () => phaseOf(started.sim) === "running", reduced);
    expect(phaseOf(started.sim)).toBe("running");
    // The next frame's ride step sees the new phase (the rides step before the activity).
    frame(started.sim, started.life, reduced);
    return started;
  }

  it("lists the rides as click volumes only while their pivot is seen, each naming its ride", () => {
    const { life } = freshSquare();
    const rideVolumes = () =>
      squareClickVolumes(life).filter(
        (volume) => volume.kind === "cylinder" && volume.target?.kind === "ride",
      );
    expect(rideVolumes()).toHaveLength(0);
    const pivot = new Object3D();
    life.rides.wheel.pivot = pivot;
    // Two volumes: the loading platform and the body of the wheel.
    expect(rideVolumes()).toHaveLength(RIDES.wheel.click.length);
    for (const volume of rideVolumes()) {
      expect(volume.kind === "cylinder" ? volume.target : null).toEqual({
        kind: "ride",
        rideId: "wheel",
      });
    }
    pivot.visible = false;
    expect(rideVolumes()).toHaveLength(0);
  });

  it("walks to the boarding point of a ride that is clicked and starts riding there", () => {
    const { sim, life } = freshSquare();
    expect(targetPoint(life, { kind: "ride", rideId: "carousel" })).toEqual({
      x: RIDES.carousel.click[0]?.x,
      z: RIDES.carousel.click[0]?.z,
    });
    expect(visit(sim, life, { kind: "ride", rideId: "ship" }, getWorldGrid(), false)).toBe(true);
    runUntil(sim, life, () => sim.activity.kind !== "heading");
    expect(sim.activity.kind).toBe("riding");
    const { boarding } = RIDES.ship;
    expect(Math.hypot(sim.follower.x - boarding.x, sim.follower.z - boarding.z)).toBeLessThan(
      SEATING.arriveM + 1,
    );
  });

  it("boards the wheel: waits for a cabin at the entrance, sits for sitDownS, then runs", () => {
    const { sim, life } = startedAt("wheel");
    expect(ridingOf(sim).phase).toBe("waiting");
    // The visitor stands at the entrance and calls the ride; it brings a cabin there and stops.
    expect(rideModeOf(sim, "wheel")).toBe("call");
    expect(rideModeOf(sim, "ship")).toBe("idle");
    runUntil(sim, life, () => phaseOf(sim) !== "waiting");
    expect(ridingOf(sim).phase).toBe("boarding");
    expect(ridingOf(sim).slot).toBeGreaterThanOrEqual(0);
    expect(sim.mount).not.toBeNull();
    runUntil(sim, life, () => phaseOf(sim) === "running");
    expect(ridingOf(sim).phase).toBe("running");
    expect(rideModeOf(sim, "wheel")).toBe("run");
    frame(sim, life, false);
    expect(life.rides.wheel.mode).toBe("run");
  });

  it("stands on the platform while it waits, and takes the ride's posture on boarding", () => {
    const { sim, life } = startedAt("carousel");
    expect(ridingOf(sim).phase).toBe("waiting");
    expect(ridingOf(sim).posture).toBe("stand");
    runUntil(sim, life, () => phaseOf(sim) !== "waiting");
    expect(ridingOf(sim).posture).toBe(RIDES.carousel.posture);
  });

  it("boards at once when reduced motion comes on while it waits for a slot", () => {
    const { sim, life } = startedAt("wheel");
    // Half way through the wheel's stop (it has not brought a cabin yet).
    expect(ridingOf(sim).phase).toBe("waiting");
    expect(life.rides.wheel.rotary.mode).toBe("stopAt");
    frame(sim, life, true);
    frame(sim, life, true);
    expect(ridingOf(sim).phase).toBe("running");
    expect(ridingOf(sim).slot).toBeGreaterThanOrEqual(0);
  });

  it("is carried up: the wheel turns and the rider's seat rises", () => {
    const { sim, life } = riding("wheel");
    const start = rideAngle(life.rides.wheel);
    frames(sim, life, RUN_S);
    expect(rideAngle(life.rides.wheel)).toBeGreaterThan(start);
    expect(sim.mount?.position.y).toBeGreaterThan(0);
    // What follows the character (the camera) follows the rider's place on the ground.
    expect(sim.follower.speed).toBe(0);
    expect(sim.follower.x).toBeCloseTo(sim.mount?.position.x ?? NaN, 6);
  });

  it("gets off the wheel after it has stopped with the rider's cabin at the entrance", () => {
    const { sim, life } = riding("wheel");
    frames(sim, life, RUN_S);
    standUp(sim, life, false);
    expect(ridingOf(sim).phase).toBe("stopping");
    expect(rideModeOf(sim, "wheel")).toBe("stopRider");
    const seconds = runUntil(sim, life, () => sim.activity.kind !== "riding");
    expect(seconds).toBeLessThanOrEqual(RIDE_SIM.stopTimeoutS);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    atBoardingPoint(sim, "wheel");
    expect(sim.follower.speed).toBe(0);
    expect(rideModeOf(sim, "wheel")).toBe("idle");
  });

  it("gets off at once on the second press (Hemen in), the ride not yet stopped", () => {
    const { sim, life } = riding("wheel");
    frames(sim, life, RUN_S);
    standUp(sim, life, false);
    expect(ridingOf(sim).phase).toBe("stopping");
    expect(rideStoppedForRider(life.rides.wheel, ridingOf(sim).slot)).toBe(false);
    standUp(sim, life, false);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    atBoardingPoint(sim, "wheel");
  });

  it("gets off at once when the ride has not stopped within stopTimeoutS", () => {
    const { sim, life } = riding("wheel");
    standUp(sim, life, false);
    // The ride is not stepped: it never stops. Only the activity runs.
    for (let t = 0; t < RIDE_SIM.stopTimeoutS - 1; t += 1) stepActivity(sim, life, 1, false);
    expect(ridingOf(sim).phase).toBe("stopping");
    stepActivity(sim, life, 2, false);
    expect(sim.activity.kind).toBe("none");
    atBoardingPoint(sim, "wheel");
  });

  it("puts the character at the boarding point when a click elsewhere or a district takes it off", () => {
    const { sim, life } = riding("wheel");
    frames(sim, life, RUN_S);
    expect(sim.mount?.position.y).toBeGreaterThan(0);
    leaveApparatus(sim);
    expect(sim.activity.kind).toBe("none");
    expect(sim.mount).toBeNull();
    atBoardingPoint(sim, "wheel");
    expect(sim.follower.speed).toBe(0);
    // The ride stops by itself, empty: nothing asks it for anything and it turns slowly again.
    expect(rideModeOf(sim, "wheel")).toBe("idle");
    stepRides(sim, life, DT, false);
    expect(life.rides.wheel.mode).toBe("idle");
  });

  it("is ended by a new walk, which starts where the character stood on the ground", () => {
    const { sim, life } = riding("wheel");
    frames(sim, life, RUN_S);
    requestMove(sim, getWorldGrid(), { x: SPAWN_POINT.x, z: SPAWN_POINT.z });
    const { x, z } = sim.follower;
    stepActivity(sim, life, DT, false);
    expect(sim.activity.kind).toBe("none");
    expect(sim.follower.x).toBe(x);
    expect(sim.follower.z).toBe(z);
  });

  it("sits astride a horse of the carousel, then gets off at its boarding point", () => {
    const { sim, life } = riding("carousel");
    expect(ridingOf(sim).posture).toBe("astride");
    const start = rideAngle(life.rides.carousel);
    frames(sim, life, RUN_S);
    expect(rideAngle(life.rides.carousel)).toBeGreaterThan(start);
    standUp(sim, life, false);
    expect(ridingOf(sim).phase).toBe("stopping");
    runUntil(sim, life, () => sim.activity.kind !== "riding");
    expect(sim.activity.kind).toBe("none");
    atBoardingPoint(sim, "carousel");
  });

  it("boards the ship at once (it rests), swings wider while ridden and settles when empty", () => {
    const { sim, life } = riding("ship");
    expect(ridingOf(sim).posture).toBe("sitHold");
    const ship = life.rides.ship;
    frames(sim, life, RUN_S);
    const early = ship.pendulum.amplitude;
    expect(early).toBeGreaterThan(0);
    frames(sim, life, RUN_S);
    expect(ship.pendulum.amplitude).toBeGreaterThan(early);
    standUp(sim, life, false);
    expect(ridingOf(sim).phase).toBe("stopping");
    // "Hemen in" works while it still swings.
    standUp(sim, life, false);
    expect(sim.activity.kind).toBe("none");
    atBoardingPoint(sim, "ship");
    // Empty, the swing dies away.
    frames(sim, life, RIDE_LIMIT_S);
    expect(ship.pendulum.amplitude).toBe(0);
  });

  it("walks up the ship's stairs before it sits down, and back down them after the ship has stopped", () => {
    const { sim, life } = startedAt("ship");
    runUntil(sim, life, () => phaseOf(sim) === "climbing");
    frames(sim, life, 1);
    expect(ridingOf(sim).posture).toBe("stand");
    expect(sim.follower.speed).toBe(RIDE_SIM.walkMps);
    const climbing = sim.mount?.position.y ?? 0;
    runUntil(sim, life, () => phaseOf(sim) === "boarding");
    expect(sim.mount?.position.y).toBeGreaterThan(climbing);
    expect(ridingOf(sim).posture).toBe("sitHold");
    runUntil(sim, life, () => phaseOf(sim) === "running");
    frames(sim, life, RUN_S);
    standUp(sim, life, false);
    runUntil(sim, life, () => phaseOf(sim) === "leaving");
    expect(phaseOf(sim)).toBe("leaving");
    // It is on the platform, not on the ground yet; then it is back where it came from.
    expect(sim.mount?.position.y).toBeGreaterThan(1);
    runUntil(sim, life, () => sim.activity.kind !== "riding");
    expect(sim.activity.kind).toBe("none");
    atBoardingPoint(sim, "ship");
    expect(sim.follower.speed).toBe(0);
  });

  it("turns round on the stairs when it is asked to get off, and a second press puts it down at once", () => {
    const { sim, life } = startedAt("ship");
    runUntil(sim, life, () => phaseOf(sim) === "climbing");
    frames(sim, life, 1);
    standUp(sim, life, false);
    expect(phaseOf(sim)).toBe("leaving");
    frame(sim, life, false);
    expect(sim.mount?.position.y).toBeGreaterThan(0);
    standUp(sim, life, false);
    expect(sim.activity.kind).toBe("none");
    atBoardingPoint(sim, "ship");
  });

  it("rides the roller coaster round its track, and brings it back to the station on İn", () => {
    const { sim, life } = startedAt("coaster");
    runUntil(sim, life, () => phaseOf(sim) === "running");
    expect(ridingOf(sim).slot).toBe(0);
    let highest = 0;
    runUntil(
      sim,
      life,
      () => {
        highest = Math.max(highest, sim.mount?.position.y ?? 0);
        return life.rides.coaster.track.s > 100;
      },
      false,
    );
    // Over the high hill with the train.
    expect(highest).toBeGreaterThan(12);
    standUp(sim, life, false);
    expect(phaseOf(sim)).toBe("stopping");
    runUntil(sim, life, () => phaseOf(sim) === "leaving");
    expect(rideAngle(life.rides.coaster)).toBe(0);
    runUntil(sim, life, () => sim.activity.kind !== "riding");
    atBoardingPoint(sim, "coaster");
    // Got off half way round ("Hemen in"): the train comes home by itself, empty.
    const again = startedAt("coaster");
    runUntil(again.sim, again.life, () => again.life.rides.coaster.track.s > 30);
    standUp(again.sim, again.life, false);
    standUp(again.sim, again.life, false);
    expect(again.sim.activity.kind).toBe("none");
    frames(again.sim, again.life, RIDE_LIMIT_S);
    expect(rideAngle(again.life.rides.coaster)).toBe(0);
  });

  it("lets the visitor off when reduced motion comes on before the coaster was boarded, and says why", () => {
    for (const phase of ["waiting", "climbing"] as const) {
      const { sim, life } = startedAt("coaster");
      if (phase === "climbing") runUntil(sim, life, () => phaseOf(sim) === "climbing");
      else ridingOf(sim).phase = "waiting";
      expect(phaseOf(sim)).toBe(phase);
      frame(sim, life, true);
      expect(sim.activity.kind).toBe("none");
      expect(life.notice?.text).toBe(RIDE_REFUSED_TEXT.coaster);
      atBoardingPoint(sim, "coaster");
    }
  });

  it("waits at the entrance, told so once, until the fun fair is built", () => {
    const { sim, life } = freshSquare();
    life.fairReady = false;
    placePlayer(sim, RIDES.wheel.boarding, 0);
    expect(visit(sim, life, { kind: "ride", rideId: "wheel" }, getWorldGrid(), false)).toBe(true);
    frames(sim, life, 1);
    expect(sim.activity.kind).toBe("heading");
    expect(life.notice).toEqual({ text: FAIR_WAIT_TEXT, count: 1 });
    life.fairReady = true;
    frame(sim, life, false);
    expect(sim.activity.kind).toBe("riding");
    expect(life.notice?.count).toBe(1);
  });

  it("puts the train at the station when reduced motion is turned on during the ride", () => {
    const { sim, life } = startedAt("coaster");
    runUntil(sim, life, () => life.rides.coaster.track.s > 30);
    frame(sim, life, true);
    expect(rideAngle(life.rides.coaster)).toBe(0);
    expect(ridingOf(sim)).toMatchObject({ phase: "running", still: true, motionChanges: 1 });
    standUp(sim, life, true);
    atBoardingPoint(sim, "coaster");
  });

  it("does not move a ride under reduced motion: the rider sits at once and gets off at once", () => {
    for (const rideId of ["wheel", "carousel", "ship"] as const) {
      const { sim, life } = startedAt(rideId, true);
      expect(ridingOf(sim)).toMatchObject({ phase: "running", still: true });
      expect(ridingOf(sim).slot).toBeGreaterThanOrEqual(0);
      const angle = rideAngle(life.rides[rideId]);
      frames(sim, life, RUN_S, true);
      expect(rideAngle(life.rides[rideId])).toBe(angle);
      standUp(sim, life, true);
      expect(sim.activity.kind).toBe("none");
      expect(sim.mount).toBeNull();
      atBoardingPoint(sim, rideId);
    }
  });

  it("counts a change of the motion setting while riding, and not while waiting", () => {
    for (const rideId of ["wheel", "carousel", "ship"] as const) {
      const { sim, life } = riding(rideId);
      expect(ridingOf(sim)).toMatchObject({ still: false, motionChanges: 0 });
      // Reduced motion turned on while riding: the ride stands still and the change is counted once.
      frames(sim, life, 1, true);
      expect(ridingOf(sim)).toMatchObject({ phase: "running", still: true, motionChanges: 1 });
      // ...and turned off again: it runs again, a second change.
      frames(sim, life, 1, false);
      expect(ridingOf(sim)).toMatchObject({ still: false, motionChanges: 2 });
      frames(sim, life, 1, false);
      expect(ridingOf(sim).motionChanges).toBe(2);
    }
  });

  it("does not count the setting while the rider only waits on the platform", () => {
    const { sim, life } = startedAt("ship");
    expect(ridingOf(sim).phase).not.toBe("running");
    frame(sim, life, true);
    expect(ridingOf(sim)).toMatchObject({ still: true, motionChanges: 0 });
  });

  it("leaves an idle wheel and carousel turning slowly and the ship at rest, all still when reduced", () => {
    const { sim, life } = freshSquare();
    const wheel = rideAngle(life.rides.wheel);
    const carousel = rideAngle(life.rides.carousel);
    frames(sim, life, RUN_S);
    expect(rideAngle(life.rides.wheel)).toBeGreaterThan(wheel);
    expect(rideAngle(life.rides.carousel)).toBeGreaterThan(carousel);
    expect(life.rides.ship.pendulum.amplitude).toBe(0);
    const still = rideAngle(life.rides.wheel);
    frames(sim, life, RUN_S, true);
    expect(rideAngle(life.rides.wheel)).toBe(still);
  });
});
