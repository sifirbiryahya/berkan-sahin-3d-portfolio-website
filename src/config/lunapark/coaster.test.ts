import { describe, expect, it } from "vitest";

import { DISTRICTS, mainGate } from "../districts";
import { DISTRICT_MODEL_IDS, DISTRICT_MODELS, modelEntry } from "../models";
import { COASTER_LAYOUT, COASTER_PIECES, COASTER_WALK, walkCoaster } from "./coaster";
import { LUNAPARK_BOUNDS, LUNAPARK_PATH } from "./layout";
import { CAROUSEL } from "./carousel";
import { coasterObstacles } from "./obstacles";
import { RIDE_IDS } from "./names";
import { RIDES } from "./rides";
import { SHIP } from "./ship";

const FULL_TURN_DEG = 360;
const CLOSE = 1e-6;
/** A walker's head: the track must pass over it where the character can go under it (metres). */
const HEAD_HEIGHT_M = 2.2;
/** How far the track and its supports stay from a path, an apron or a boarding point (metres). */
const KEEP_CLEAR_M = 3;
/** How far a ride's line of sight from the arrival stays clear of the supports (metres). */
const SIGHT_CLEAR_M = 2.5;
const lunapark = DISTRICTS.lunapark;

function distanceToSegment(
  p: { x: number; z: number },
  a: { x: number; z: number },
  b: { x: number; z: number },
): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

describe("the roller coaster's layout (stage 15E')", () => {
  it("is a closed track: the walk ends where it started, with the heading it started with", () => {
    const { start } = COASTER_LAYOUT;
    expect(Math.abs(COASTER_WALK.end.x - start.x)).toBeLessThan(CLOSE);
    expect(Math.abs(COASTER_WALK.end.z - start.z)).toBeLessThan(CLOSE);
    expect(Math.abs(COASTER_WALK.end.y - start.y)).toBeLessThan(CLOSE);
    const turned = (COASTER_WALK.end.headingDeg - start.headingDeg) % FULL_TURN_DEG;
    expect(Math.abs(turned)).toBe(0);
  });

  it("uses only pieces the kit has baked, each one placed once per step", () => {
    expect(COASTER_WALK.placements).toHaveLength(COASTER_LAYOUT.steps.length);
    const ids = new Set<string>(Object.values(DISTRICT_MODELS.lunaparkCoaster));
    for (const spec of Object.values(COASTER_PIECES)) {
      expect(ids.has(spec.model), spec.model).toBe(true);
      expect(DISTRICT_MODEL_IDS, spec.model).toContain(spec.model);
      expect(modelEntry(spec.model)?.pack, spec.model).toBe("coaster-kit");
    }
  });

  it("climbs and descends by the same amount, and a reversed piece goes down", () => {
    const rise = COASTER_WALK.placements.reduce((sum, p) => sum + (p.to.y - p.from.y), 0);
    expect(Math.abs(rise)).toBeLessThan(CLOSE);
    const reversed = COASTER_LAYOUT.steps.findIndex((step) => "reversed" in step);
    const placement = COASTER_WALK.placements[reversed];
    expect(placement && placement.to.y - placement.from.y).toBeLessThan(0);
  });

  it("keeps the track over a walker's head, so only its supports are in the way", () => {
    for (const placement of COASTER_WALK.placements) {
      expect(placement.from.y, placement.kind).toBeGreaterThan(HEAD_HEIGHT_M);
      expect(placement.to.y, placement.kind).toBeGreaterThan(HEAD_HEIGHT_M);
    }
  });

  it("puts a support under every piece's start and the middle of every corner", () => {
    const corners = COASTER_LAYOUT.steps.filter((step) => step.kind === "corner").length;
    expect(COASTER_WALK.supports).toHaveLength(COASTER_LAYOUT.steps.length + corners);
    expect(new Set(COASTER_WALK.supports.map((s) => s.id)).size).toBe(COASTER_WALK.supports.length);
  });

  it("has a solid obstacle on each support (its footprint on the navigation grid)", () => {
    const obstacles = coasterObstacles();
    expect(obstacles).toHaveLength(COASTER_WALK.supports.length);
    for (const support of COASTER_WALK.supports) {
      const found = obstacles.find((o) => o.id === `lunapark:coaster:${support.id}`);
      expect(found?.kind, support.id).toBe("circle");
      if (found?.kind === "circle") {
        expect(found.center.x).toBeCloseTo(support.x, 6);
        expect(found.center.z).toBeCloseTo(support.z, 6);
        expect(found.radius).toBe(COASTER_LAYOUT.support.solidM);
      }
    }
  });

  it("stays inside the district, inside its fence", () => {
    const margin = COASTER_LAYOUT.support.solidM;
    for (const stand of COASTER_WALK.supports) {
      expect(stand.x - margin, stand.id).toBeGreaterThan(LUNAPARK_BOUNDS.minX);
      expect(stand.x + margin, stand.id).toBeLessThan(LUNAPARK_BOUNDS.maxX);
      expect(stand.z - margin, stand.id).toBeGreaterThan(LUNAPARK_BOUNDS.minZ);
      expect(stand.z + margin, stand.id).toBeLessThan(LUNAPARK_BOUNDS.maxZ);
    }
  });

  it("keeps clear of the paths, the carousel's apron, the boarding points and the ship's swing", () => {
    const keepClear = KEEP_CLEAR_M + COASTER_LAYOUT.support.solidM;
    for (const stand of COASTER_WALK.supports) {
      for (const run of LUNAPARK_PATH.runs) {
        const dx = Math.max(run.box.minX - stand.x, 0, stand.x - run.box.maxX);
        const dz = Math.max(run.box.minZ - stand.z, 0, stand.z - run.box.maxZ);
        expect(Math.hypot(dx, dz), `${stand.id} / ${run.id}`).toBeGreaterThan(keepClear);
      }
      expect(
        Math.hypot(stand.x - CAROUSEL.center.x, stand.z - CAROUSEL.center.z),
        `${stand.id} / carousel`,
      ).toBeGreaterThan(CAROUSEL.solidRadiusM + keepClear);
      for (const id of RIDE_IDS) {
        const { boarding } = RIDES[id];
        expect(
          Math.hypot(stand.x - boarding.x, stand.z - boarding.z),
          `${stand.id} / ${id}`,
        ).toBeGreaterThan(keepClear);
      }
      // The ship swings its hull over the ground between these z values and out to this x.
      const swing = SHIP.armM + SHIP.hull.lengthM / 2;
      expect(
        Math.hypot(stand.x - SHIP.center.x, stand.z - SHIP.center.z),
        `${stand.id} / ship`,
      ).toBeGreaterThan(swing * Math.sin((SHIP.motion.maxAmplitudeDeg * Math.PI) / 180));
    }
  });

  it("keeps the rides in view: no support stands on the line from the arrival to a ride", () => {
    const from = lunapark.arrival;
    for (const id of RIDE_IDS) {
      const { boarding } = RIDES[id];
      const ride = { x: boarding.x, z: boarding.z };
      for (const stand of COASTER_WALK.supports) {
        expect(distanceToSegment(stand, from, ride), `${stand.id} / ${id}`).toBeGreaterThan(
          SIGHT_CLEAR_M,
        );
      }
    }
    // And the gate's line down to the arrival is the main path: nothing of the coaster is near it.
    const gate = mainGate(lunapark).approach;
    for (const stand of COASTER_WALK.supports) {
      expect(distanceToSegment(stand, gate, from), stand.id).toBeGreaterThan(SIGHT_CLEAR_M);
    }
  });

  it("can be walked again from another start (the layout is data, for the ridable stage 12G)", () => {
    const shifted = walkCoaster({
      ...COASTER_LAYOUT,
      start: { ...COASTER_LAYOUT.start, x: -17 },
    });
    expect(shifted.placements[0]?.x).toBeCloseTo(-17, 6);
    expect(shifted.supports).toHaveLength(COASTER_WALK.supports.length);
  });
});
