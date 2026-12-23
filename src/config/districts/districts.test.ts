import { describe, expect, it } from "vitest";

import { COAST_X, PLAZA } from "../world";
import {
  DISTRICT_IDS,
  DISTRICT_LIST,
  DISTRICTS,
  OPEN_DISTRICTS,
  RESERVED_LAND,
  TRUNK_PATHS,
  boxContains,
  districtAt,
  districtWalkBoxes,
  gatePose,
  mainGate,
  outdoorWalkBoxes,
  type GroundBox,
} from ".";

function overlaps(a: GroundBox, b: GroundBox): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
}

/** Shortest distance from the plaza centre to a box. */
function distanceFromCentre(box: GroundBox): number {
  const dx = Math.max(box.minX - PLAZA.center.x, 0, PLAZA.center.x - box.maxX);
  const dz = Math.max(box.minZ - PLAZA.center.z, 0, PLAZA.center.z - box.maxZ);
  return Math.hypot(dx, dz);
}

describe("the district registry", () => {
  it("has one entry per id, keyed by its own id", () => {
    expect(DISTRICT_LIST.map((district) => district.id)).toEqual([...DISTRICT_IDS]);
    for (const id of DISTRICT_IDS) expect(DISTRICTS[id].id).toBe(id);
  });

  it("opens the garden, the park, the fun fair, the gym and the pier (stages 12B to 12F) and reserves the rest", () => {
    expect(OPEN_DISTRICTS.map((district) => district.id)).toEqual([
      "garden",
      "park",
      "lunapark",
      "gym",
      "pier",
    ]);
  });

  it("gives the garden room for its flowers: a bigger triangle budget than the others (the gym's machines and the fun fair's models have their own, stages 16 and 18)", () => {
    expect(DISTRICTS.garden.budget).toEqual({ drawCalls: 25, triangles: 45_000 });
    const own = ["garden", "gym", "lunapark"];
    for (const district of DISTRICT_LIST.filter((entry) => !own.includes(entry.id))) {
      expect(district.budget.triangles, district.id).toBeLessThan(
        DISTRICTS.garden.budget.triangles,
      );
    }
  });

  it("keeps the districts apart, off the square and on their side of the coast", () => {
    for (const [index, a] of DISTRICT_LIST.entries()) {
      expect(a.bounds.minX, a.id).toBeLessThan(a.bounds.maxX);
      expect(a.bounds.minZ, a.id).toBeLessThan(a.bounds.maxZ);
      expect(distanceFromCentre(a.bounds), a.id).toBeGreaterThan(PLAZA.radius);
      if (a.overWater) expect(a.bounds.maxX, a.id).toBeGreaterThan(COAST_X);
      else expect(a.bounds.maxX, a.id).toBeLessThanOrEqual(COAST_X);
      for (const b of DISTRICT_LIST.slice(index + 1)) {
        // The pier starts on the gym's beach: those two touch on purpose.
        if (a.overWater || b.overWater) continue;
        expect(overlaps(a.bounds, b.bounds), `${a.id} / ${b.id}`).toBe(false);
      }
    }
  });

  it("puts every gate on its district's outline, facing in, with the approach inside", () => {
    for (const district of DISTRICT_LIST) {
      expect(district.gates.length, district.id).toBeGreaterThan(0);
      for (const gate of district.gates) {
        const pose = gatePose(district, gate);
        expect(boxContains(district.bounds, pose.point), `${district.id}:${gate.id}`).toBe(true);
        expect(boxContains(district.bounds, pose.approach), `${district.id}:${gate.id}`).toBe(true);
        // The connector covers the gap and reaches inside the district.
        expect(boxContains(gate.connector, pose.point), `${district.id}:${gate.id}`).toBe(true);
        expect(overlaps(gate.connector, district.bounds), `${district.id}:${gate.id}`).toBe(true);
      }
    }
    expect(mainGate(DISTRICTS.park).yawDeg).toBe(0);
    expect(mainGate(DISTRICTS.garden).yawDeg).toBe(-90);
  });

  it("ends a walk to a district inside it, clear of its fence", () => {
    for (const district of DISTRICT_LIST) {
      const floor = districtWalkBoxes(district)[0];
      if (!floor) throw new Error("no floor");
      expect(boxContains(floor, district.arrival), district.id).toBe(true);
    }
  });

  it("finds the district a point is in", () => {
    expect(districtAt(mainGate(DISTRICTS.park).approach)?.id).toBe("park");
    expect(districtAt(PLAZA.center)).toBeNull();
  });

  it("walks the open districts, their connectors and the trunk paths only", () => {
    const boxes = outdoorWalkBoxes();
    for (const path of TRUNK_PATHS) expect(boxes.some((box) => box.id === path.id)).toBe(true);
    for (const district of DISTRICT_LIST) {
      const listed = boxes.some((box) => box.id === `district:${district.id}`);
      expect(listed, district.id).toBe(district.open);
    }
    // The floor stays inside the fence line.
    const [floor] = districtWalkBoxes(DISTRICTS.park);
    expect(floor?.minX).toBeGreaterThan(DISTRICTS.park.bounds.minX);
    expect(floor?.maxZ).toBeLessThan(DISTRICTS.park.bounds.maxZ);
  });

  it("joins every connector to a trunk path or the square", () => {
    const trunk = TRUNK_PATHS.map((path) => path.box);
    for (const district of DISTRICT_LIST.filter((d) => !d.overWater)) {
      for (const gate of district.gates) {
        const joinsTrunk = trunk.some((box) => overlaps(box, gate.connector));
        const joinsSquare = distanceFromCentre(gate.connector) < PLAZA.radius;
        expect(joinsTrunk || joinsSquare, `${district.id}:${gate.id}`).toBe(true);
      }
    }
  });

  it("reserves the land of every district on land, open or not", () => {
    for (const district of DISTRICT_LIST.filter((d) => !d.overWater)) {
      expect(RESERVED_LAND).toContain(district.bounds);
    }
    expect(RESERVED_LAND).not.toContain(DISTRICTS.pier.bounds);
  });
});
