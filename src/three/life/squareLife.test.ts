import { Object3D } from "three";
import { describe, expect, it } from "vitest";

import { ANIMALS } from "@/config/animals";
import { CHARACTER } from "@/config/character";
import { PETTING, SEATING, SIT_HIP_HEIGHT_M } from "@/config/squareLife";
import { SPAWN_POINT } from "@/config/world";

import { createBrain } from "../animals/animalBrain";
import { createPlayerSim, placePlayer, requestMove, type PlayerSim } from "../character/playerSim";
import { stepFollower } from "../movement/follower";
import { getWorldGrid } from "../navigation/worldGrid";
import {
  createSquareLife,
  petStandPoint,
  squareClickVolumes,
  stepActivity,
  swingAngle,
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
  it("has one per seat (benches and swings) and one per animal, each naming its target", () => {
    const { life } = freshSquare();
    const volumes = squareClickVolumes(life);
    expect(volumes).toHaveLength(life.seats.length + life.animals.size);
    expect(life.seats.some((seat) => seat.kind === "bench")).toBe(true);
    expect(life.seats.some((seat) => seat.kind === "swing")).toBe(true);
    for (const volume of volumes) {
      expect(volume.kind === "cylinder" && volume.target !== undefined).toBe(true);
    }
  });
});

describe("sitting", () => {
  it.each(["bench", "swing"] as const)(
    "on a %s: walks there, sits, and a new walk stands up",
    (kind) => {
      const { sim, life } = freshSquare();
      const seat = life.seats.find((candidate) => candidate.kind === kind);
      if (!seat) throw new Error(`no ${kind}`);
      const pivot = new Object3D();
      if (seat.swing) life.pivots.set(seat.id, pivot);

      expect(visit(sim, life, { kind: "seat", seatId: seat.id }, getWorldGrid(), false)).toBe(true);
      walkUntilThere(sim, life);
      expect(sim.activity).toMatchObject({ kind: "seated", seatId: seat.id });
      expect(sim.mount).not.toBeNull();
      // Once the body has slid onto it, the hips rest on the seat.
      for (let t = 0; t <= SEATING.sitDownS; t += DT) stepActivity(sim, life, DT, false);
      const hips = (sim.mount?.position.y ?? 0) + SIT_HIP_HEIGHT_M * CHARACTER.scale;
      if (!seat.swing) expect(hips).toBeCloseTo(seat.seatHeightM);
      if (seat.swing) expect(pivot.userData.occupied).toBe(true);

      requestMove(sim, getWorldGrid(), { x: SPAWN_POINT.x, z: SPAWN_POINT.z });
      stepActivity(sim, life, DT, false);
      expect(sim.activity.kind).toBe("none");
      expect(sim.mount).toBeNull();
      if (seat.swing) expect(pivot.userData.occupied).toBe(false);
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
