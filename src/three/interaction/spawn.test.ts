import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { HOUSES } from "@/config/routes";
import { SPAWN_POINT, WORLD_HOUSES } from "@/config/world";
import { degToRad, pointAhead } from "@/lib/geometry";

import { isWalkable } from "../navigation/grid";
import { getWorldGrid } from "../navigation/worldGrid";
import { TRANSITION } from "@/config/transition";

import { HOUSE } from "@/config/builders";

import {
  createInitialPlayerSim,
  doorCloseYawDeg,
  doorEntryPose,
  doorExitPose,
  doorwayPose,
  openDoorTip,
} from "./spawn";

describe("door poses", () => {
  it.each(HOUSES.map((house) => house.id))(
    "%s: stands on the door-front point, walkable, exiting towards the plaza",
    (id) => {
      const house = WORLD_HOUSES[id];
      const exit = doorExitPose(id);

      expect(exit.point).toEqual({ x: house.doorApproachPoint.x, z: house.doorApproachPoint.z });
      expect(isWalkable(getWorldGrid(), exit.point)).toBe(true);
      // Facing the plaza means facing away from the door: ahead of the point is farther from the house.
      const ahead = pointAhead({ x: exit.point.x, y: 0, z: exit.point.z }, exit.yawDeg, 1);
      const away = Math.hypot(ahead.x - house.position.x, ahead.z - house.position.z);
      const here = Math.hypot(exit.point.x - house.position.x, exit.point.z - house.position.z);
      expect(away).toBeGreaterThan(here);
    },
  );

  it("walking up to a door faces the door (the opposite of leaving it)", () => {
    for (const house of HOUSES) {
      const exit = doorExitPose(house.id);
      const entry = doorEntryPose(house.id);
      expect(entry.point).toEqual(exit.point);
      expect(Math.cos(degToRad(entry.yawDeg - exit.yawDeg))).toBeCloseTo(-1);
    }
  });
});

describe("createInitialPlayerSim", () => {
  it("starts in the middle of the plaza the first time", () => {
    const sim = createInitialPlayerSim(null);
    expect(sim.follower).toMatchObject({ x: SPAWN_POINT.x, z: SPAWN_POINT.z });
    expect(sim.follower.yaw).toBeCloseTo(degToRad(CHARACTER.spawnYawDeg));
  });

  it("starts in front of the house it last visited", () => {
    const sim = createInitialPlayerSim("contact");
    const { point, yawDeg } = doorExitPose("contact");
    expect(sim.follower).toMatchObject({ x: point.x, z: point.z });
    expect(sim.follower.yaw).toBeCloseTo(degToRad(yawDeg));
    expect(sim.target).toEqual(point);
  });
});

describe("doorwayPose", () => {
  it.each(HOUSES.map((house) => house.id))("%s: just behind the door plane, facing out", (id) => {
    const house = WORLD_HOUSES[id];
    const { point, yawDeg } = doorwayPose(id);

    expect(yawDeg).toBe(house.yawDeg);
    const toDoor = Math.hypot(point.x - house.doorPoint.x, point.z - house.doorPoint.z);
    expect(toDoor).toBeCloseTo(TRANSITION.doorway.insetM);
    const toCentre = (p: { x: number; z: number }) =>
      Math.hypot(p.x - house.position.x, p.z - house.position.z);
    expect(toCentre(point)).toBeLessThan(toCentre(house.doorPoint));
  });

  it("starts a player in the doorway, out of sight, when the scene is mounted mid-exit", () => {
    const sim = createInitialPlayerSim("posts", true);
    const { point } = doorwayPose("posts");
    expect(sim.hidden).toBe(true);
    expect(sim.follower).toMatchObject({ x: point.x, z: point.z });
    expect(createInitialPlayerSim("posts", false).hidden).toBe(false);
  });
});

describe("the open door leaf", () => {
  const ARM_REACH_M = 1.6;

  it.each(HOUSES.map((house) => house.id))(
    "%s: its free edge is a leaf's width from the hinge and out in front of the door",
    (id) => {
      const house = WORLD_HOUSES[id];
      const tip = openDoorTip(id);
      // The hinge is at the left jamb of the door; the leaf is exactly one door width long.
      const yaw = degToRad(house.yawDeg);
      const hinge = {
        x: house.doorPoint.x - (HOUSE.door.width / 2) * Math.cos(yaw),
        z: house.doorPoint.z + (HOUSE.door.width / 2) * Math.sin(yaw),
      };
      // (The leaf sits a few centimetres in front of the wall: the hinge is that far out too.)
      const outset = HOUSE.plinth.overhang + HOUSE.door.thickness / 2;
      const hingeOut = {
        x: hinge.x + outset * Math.sin(yaw),
        z: hinge.z + outset * Math.cos(yaw),
      };
      expect(Math.hypot(tip.x - hingeOut.x, tip.z - hingeOut.z)).toBeCloseTo(HOUSE.door.width, 6);
      // On the plaza side of the door plane.
      const inFront =
        (tip.x - house.doorPoint.x) * Math.sin(yaw) + (tip.z - house.doorPoint.z) * Math.cos(yaw);
      expect(inFront).toBeGreaterThan(0);
    },
  );

  it.each(HOUSES.map((house) => house.id))(
    "%s: from the door-front point the leaf's edge is within reach and the character faces it",
    (id) => {
      const from = doorExitPose(id).point;
      const tip = openDoorTip(id);
      expect(Math.hypot(tip.x - from.x, tip.z - from.z)).toBeLessThan(ARM_REACH_M);
      const yaw = degToRad(doorCloseYawDeg(id));
      expect(Math.cos(yaw - Math.atan2(tip.x - from.x, tip.z - from.z))).toBeCloseTo(1);
      // It faces the door, not the plaza: one step ahead is nearer to the house.
      const ahead = pointAhead({ x: from.x, y: 0, z: from.z }, doorCloseYawDeg(id), 1);
      const house = WORLD_HOUSES[id];
      expect(Math.hypot(ahead.x - house.position.x, ahead.z - house.position.z)).toBeLessThan(
        Math.hypot(from.x - house.position.x, from.z - house.position.z),
      );
    },
  );
});
