import { Mesh } from "three";
import { describe, expect, it } from "vitest";

import { DOOR_LANES, PROP_CLEARANCE, distanceToSegment } from "@/config/props";
import {
  PLAYGROUND_NAMES,
  PLAYGROUND_OBSTACLES,
  SEESAW_REST_TILT,
  SWING_SET,
  playgroundPoint,
} from "@/config/playground";
import { GROUND_SAMPLES, PLAZA, SPAWN_POINT, WORLD_HOUSE_LIST } from "@/config/world";
import { groundDistance } from "@/lib/geometry";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { countStats } from "../stats";

import { createPlayground } from "./createPlayground";

const mats = createFlatMaterialSet();

/** Corners of a rectangle obstacle on the ground. */
function corners(rect: (typeof PLAYGROUND_OBSTACLES)[number]) {
  const yaw = (rect.yawDeg * Math.PI) / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => {
      const x = (sx * rect.width) / 2;
      const z = (sz * rect.depth) / 2;
      return { x: rect.center.x + x * cos + z * sin, z: rect.center.z - x * sin + z * cos };
    }),
  );
}

describe("createPlayground", () => {
  const group = createPlayground(mats);

  it("is two static meshes plus one mesh per swing seat and the seesaw plank", () => {
    const stats = countStats(group);
    expect(stats.meshes).toBe(2 + SWING_SET.seats.count + 1);
  });

  it("names the pivots of the moving parts", () => {
    for (let index = 0; index < SWING_SET.seats.count; index += 1) {
      const seat = group.getObjectByName(PLAYGROUND_NAMES.swingSeat(index));
      expect(seat?.children[0]).toBeInstanceOf(Mesh);
    }
    const plank = group.getObjectByName(PLAYGROUND_NAMES.seesawPlank);
    expect(plank?.rotation.z).toBeCloseTo(SEESAW_REST_TILT);
  });
});

describe("the playground corner on the square", () => {
  const points = PLAYGROUND_OBSTACLES.flatMap(corners);

  it("lies on the plaza", () => {
    for (const point of points) {
      expect(Math.hypot(point.x, point.z)).toBeLessThan(PLAZA.radius);
    }
  });

  it("leaves the spawn point, the ground samples and every door approach free", () => {
    const keep = [SPAWN_POINT, ...Object.values(GROUND_SAMPLES)];
    for (const house of WORLD_HOUSE_LIST) keep.push(house.doorApproachPoint);
    const center = playgroundPoint({ x: 0, z: 0 });
    for (const point of keep) {
      for (const corner of points) {
        expect(groundDistance({ ...corner, y: 0 }, point)).toBeGreaterThan(PROP_CLEARANCE.spawn);
      }
      expect(groundDistance(center, point)).toBeGreaterThan(PROP_CLEARANCE.spawn);
    }
  });

  it("keeps out of the walking lane from every door to the fountain", () => {
    for (const lane of DOOR_LANES) {
      for (const corner of points) {
        expect(distanceToSegment(corner, lane.from, lane.to)).toBeGreaterThan(
          PROP_CLEARANCE.doorLane,
        );
      }
    }
  });
});
