import { describe, expect, it } from "vitest";

import { groundDistance, yawFacing, type Vec3 } from "@/lib/geometry";

import { HOUSES, ROUTES, type HouseId } from "./routes";
import {
  COAST_X,
  DOOR_FRONT_DISTANCE,
  FOUNTAIN,
  HOUSE_PLACEMENTS,
  OBSTACLES,
  PLAZA,
  SPAWN_POINT,
  WORLD_HOUSE_LIST,
  WORLD_HOUSES,
  isOnPlaza,
  type WorldHouse,
} from "./world";

const IDS: HouseId[] = ["about", "cv", "posts", "contact"];
const MIN_HOUSE_GAP_M = 5;
/** A door may turn this far away from the fountain to show itself to the camera. */
const MAX_DOOR_TURN_DEG = 60;
const PERIMETER_SAMPLES = 200;

/** Distance from a ground point to an oriented rectangle (0 inside). */
function distanceToHouse(point: Vec3, house: WorldHouse): number {
  const yaw = (house.yawDeg / 180) * Math.PI;
  const dx = point.x - house.position.x;
  const dz = point.z - house.position.z;
  // Rotate into the house's own frame (x along the facade, z towards the front).
  const localX = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const localZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return Math.hypot(
    Math.max(Math.abs(localX) - house.footprint.width / 2, 0),
    Math.max(Math.abs(localZ) - house.footprint.depth / 2, 0),
  );
}

function perimeter(house: WorldHouse): Vec3[] {
  const yaw = (house.yawDeg / 180) * Math.PI;
  const { width, depth } = house.footprint;
  const points: Vec3[] = [];
  for (let i = 0; i <= PERIMETER_SAMPLES; i += 1) {
    const t = i / PERIMETER_SAMPLES;
    const edges: [number, number][] = [
      [-width / 2 + t * width, -depth / 2],
      [-width / 2 + t * width, depth / 2],
      [-width / 2, -depth / 2 + t * depth],
      [width / 2, -depth / 2 + t * depth],
    ];
    for (const [lx, lz] of edges) {
      points.push({
        x: house.position.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
        y: 0,
        z: house.position.z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
      });
    }
  }
  return points;
}

function gapBetween(a: WorldHouse, b: WorldHouse): number {
  return Math.min(...perimeter(a).map((point) => distanceToHouse(point, b)));
}

describe("WORLD_HOUSES", () => {
  it("places every house exactly once, with the route and label from config/routes", () => {
    expect(Object.keys(WORLD_HOUSES).sort()).toEqual([...IDS].sort());
    expect(WORLD_HOUSE_LIST).toHaveLength(4);
    for (const house of HOUSES) {
      expect(WORLD_HOUSES[house.id]).toMatchObject({
        id: house.id,
        route: house.href,
        label: house.label,
      });
    }
    expect(WORLD_HOUSES.cv.route).toBe(ROUTES.cv);
  });

  it("turns every door towards the plaza: at most 60 degrees off the fountain", () => {
    for (const house of WORLD_HOUSE_LIST) {
      const off = Math.abs(yawFacing(house.position, FOUNTAIN.position) - house.yawDeg);
      expect(Math.min(off, 360 - off), house.id).toBeLessThanOrEqual(MAX_DOOR_TURN_DEG);
    }
  });

  it("derives the door point on the front wall and the approach point in front of it", () => {
    for (const house of WORLD_HOUSE_LIST) {
      expect(groundDistance(house.doorPoint, house.position)).toBeCloseTo(
        house.footprint.depth / 2,
      );
      expect(groundDistance(house.doorApproachPoint, house.doorPoint)).toBeCloseTo(
        DOOR_FRONT_DISTANCE,
      );
      // The approach point is nearer to the fountain than the door is.
      expect(groundDistance(house.doorApproachPoint, FOUNTAIN.position)).toBeLessThan(
        groundDistance(house.doorPoint, FOUNTAIN.position),
      );
    }
  });

  it("keeps the approach points on the plaza, clear of the fountain and of every house", () => {
    for (const house of WORLD_HOUSE_LIST) {
      expect(isOnPlaza(house.doorApproachPoint)).toBe(true);
      expect(groundDistance(house.doorApproachPoint, FOUNTAIN.position)).toBeGreaterThan(
        FOUNTAIN.keepOutRadius,
      );
      for (const other of WORLD_HOUSE_LIST) {
        expect(distanceToHouse(house.doorApproachPoint, other)).toBeGreaterThan(0.5);
      }
    }
  });

  it("keeps every house at least a few metres from the others", () => {
    for (let i = 0; i < WORLD_HOUSE_LIST.length; i += 1) {
      for (let j = i + 1; j < WORLD_HOUSE_LIST.length; j += 1) {
        const a = WORLD_HOUSE_LIST[i];
        const b = WORLD_HOUSE_LIST[j];
        if (!a || !b) throw new Error("missing house");
        expect(gapBetween(a, b), `${a.id} <-> ${b.id}`).toBeGreaterThanOrEqual(MIN_HOUSE_GAP_M);
      }
    }
  });

  it("stands the houses on the plaza and on the land side of the coast", () => {
    for (const house of WORLD_HOUSE_LIST) {
      expect(isOnPlaza(house.position)).toBe(true);
      for (const corner of perimeter(house)) expect(corner.x).toBeLessThan(COAST_X);
    }
  });

  it("matches the placement table", () => {
    for (const id of IDS) expect(WORLD_HOUSES[id].position).toEqual(HOUSE_PLACEMENTS[id].position);
  });
});

describe("spawn point and obstacles", () => {
  it("spawns on the plaza, in the open, between the camera and the fountain", () => {
    expect(isOnPlaza(SPAWN_POINT)).toBe(true);
    expect(groundDistance(SPAWN_POINT, FOUNTAIN.position)).toBeGreaterThan(FOUNTAIN.keepOutRadius);
    for (const house of WORLD_HOUSE_LIST) {
      expect(distanceToHouse(SPAWN_POINT, house)).toBeGreaterThan(1);
    }
    expect(SPAWN_POINT.z).toBeGreaterThan(FOUNTAIN.position.z);
  });

  it("lists every house and the fountain as an obstacle", () => {
    expect(OBSTACLES.map((obstacle) => obstacle.id).sort()).toEqual(
      ["fountain", ...IDS.map((id) => `house:${id}`)].sort(),
    );
  });

  it("has a plaza that contains the fountain", () => {
    expect(isOnPlaza(FOUNTAIN.position)).toBe(true);
    expect(PLAZA.radius).toBeGreaterThan(FOUNTAIN.keepOutRadius);
  });
});
