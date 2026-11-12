import { describe, expect, it } from "vitest";

import { GULLS, PIGEONS } from "@/config/birds";
import { COAST_X, FOUNTAIN } from "@/config/world";

import {
  createBirdPose,
  createPigeons,
  gullFlights,
  gullPose,
  pigeonPose,
  stepPigeon,
} from "./birdMotion";

const DT = 1 / 30;

function ringOf(x: number, z: number): number {
  return Math.hypot(x - FOUNTAIN.position.x, z - FOUNTAIN.position.z);
}

describe("gulls", () => {
  it("circle over the sea, high up, all the time", () => {
    const pose = createBirdPose();
    for (const flight of gullFlights(GULLS.count.high)) {
      for (let t = 0; t < 120; t += 1.7) {
        gullPose(flight, t, pose);
        expect(pose.x).toBeGreaterThan(COAST_X);
        expect(pose.y).toBeGreaterThan(GULLS.heightM[0] - GULLS.bobM - 1e-6);
        expect(pose.flap).toBeGreaterThanOrEqual(0);
        expect(pose.flap).toBeLessThanOrEqual(1);
      }
    }
  });

  it("face the way they fly", () => {
    const [flight] = gullFlights(1);
    if (!flight) throw new Error("no gull");
    const a = gullPose(flight, 10, createBirdPose());
    const b = gullPose(flight, 10 + 0.05, createBirdPose());
    const travel = Math.atan2(b.x - a.x, b.z - a.z);
    expect(Math.abs(Math.atan2(Math.sin(travel - a.yaw), Math.cos(travel - a.yaw)))).toBeLessThan(
      0.1,
    );
  });
});

describe("pigeons", () => {
  it("peck round the fountain on the ring while nobody comes near", () => {
    const pigeons = createPigeons(PIGEONS.count.high);
    const pose = createBirdPose();
    for (let t = 0; t < 30; t += DT) {
      for (const pigeon of pigeons) {
        stepPigeon(pigeon, DT, null, false);
        pigeonPose(pigeon, t, false, pose);
        expect(pigeon.mode).toBe("ground");
        expect(pose.y).toBe(0);
        const ring = ringOf(pose.x, pose.z);
        expect(ring).toBeGreaterThanOrEqual(PIGEONS.ringM[0] - 1e-6);
        expect(ring).toBeLessThanOrEqual(PIGEONS.ringM[1] + 1e-6);
      }
    }
  });

  it("fly off when the player comes close, and land again further round", () => {
    const [pigeon] = createPigeons(1);
    if (!pigeon) throw new Error("no pigeon");
    const pose = pigeonPose(pigeon, 0, false, createBirdPose());
    const startAngle = pigeon.angle;
    stepPigeon(pigeon, DT, { x: pose.x, z: pose.z }, false);
    expect(pigeon.mode).toBe("flying");
    let highest = 0;
    for (let t = 0; t < PIGEONS.flightS + 1; t += DT) {
      stepPigeon(pigeon, DT, null, false);
      highest = Math.max(highest, pigeonPose(pigeon, t, false, createBirdPose()).y);
    }
    expect(highest).toBeGreaterThan(PIGEONS.flightHeightM / 2);
    expect(pigeon.mode).toBe("ground");
    expect(pigeon.angle).not.toBeCloseTo(startAngle);
  });

  it("stay put and do not fly under reduced motion", () => {
    const [pigeon] = createPigeons(1);
    if (!pigeon) throw new Error("no pigeon");
    const before = pigeonPose(pigeon, 0, true, createBirdPose());
    for (let t = 0; t < 10; t += DT) stepPigeon(pigeon, DT, { x: before.x, z: before.z }, true);
    const after = pigeonPose(pigeon, 10, true, createBirdPose());
    expect(pigeon.mode).toBe("ground");
    expect(after.x).toBeCloseTo(before.x);
    expect(after.pitch).toBe(0);
  });
});
