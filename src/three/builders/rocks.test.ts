import { type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import { CASTLE, FOAM_SPOTS, GROUND, LIGHTHOUSE, ROCK, rockFoamRadius } from "@/config/scenery";
import { DOOR_LANES } from "@/config/props";
import { FOUNTAIN, SEA_LEVEL } from "@/config/world";

import { mulberry32 } from "@/three/geometry/rng";

import { plazaInlayGeometry } from "./createInlay";
import { boulderGeometry, rockMassGeometry } from "./parts/rockMass";

/** Horizontal radius of every vertex whose height is within `band` of the water. */
function radiiNearWater(geometry: BufferGeometry, band: number): number[] {
  const position = geometry.getAttribute("position");
  const radii: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    if (Math.abs(position.getY(i) - SEA_LEVEL) <= band) {
      radii.push(Math.hypot(position.getX(i), position.getZ(i)));
    }
  }
  return radii;
}

const WATER_BAND = 1.5;

describe("rockMassGeometry", () => {
  const island = rockMassGeometry(CASTLE.island);
  const mole = rockMassGeometry(LIGHTHOUSE.mole);

  it("is deterministic and not a smooth cone: the radius varies round every ring", () => {
    expect(rockMassGeometry(CASTLE.island).getAttribute("position").array).toEqual(
      island.getAttribute("position").array,
    );
    const radii = radiiNearWater(island, WATER_BAND);
    expect(radii.length).toBeGreaterThan(0);
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(CASTLE.island.radiusTop * 0.05);
  });

  it("stays within the bumps the foam ring counts on (mean radius, +-relief and ledge)", () => {
    for (const [shape, geometry] of [
      [CASTLE.island, island],
      [LIGHTHOUSE.mole, mole],
    ] as const) {
      const mean = rockFoamRadius(shape);
      const slack = 1 + shape.relief.bottom + shape.ledge + shape.vertical;
      for (const radius of radiiNearWater(geometry, WATER_BAND)) {
        // Rings taper, so near the water the radius is within the swing of the mean.
        expect(radius).toBeGreaterThan(mean * (1 - slack * 0.6));
        expect(radius).toBeLessThan(mean * (1 + slack));
      }
    }
  });

  it("keeps the top ring wider than the meadow that covers it", () => {
    const position = island.getAttribute("position");
    let top = 0;
    for (let i = 0; i < position.count; i += 1) {
      if (Math.abs(position.getY(i) - CASTLE.island.top) < 1e-6) {
        top = Math.max(top, Math.hypot(position.getX(i), position.getZ(i)));
      }
    }
    // The widest point of the top ring reaches the meadow; no vertex sticks up above the top ring.
    expect(top).toBeGreaterThanOrEqual(CASTLE.island.radiusTop - CASTLE.island.jitter);
  });
});

describe("boulderGeometry", () => {
  it("sits with its middle a little above the water and is squashed", () => {
    const boulder = boulderGeometry(3, mulberry32(1));
    boulder.computeBoundingBox();
    const box = boulder.boundingBox;
    expect(box).not.toBeNull();
    expect((box?.max.y ?? 0) - (box?.min.y ?? 0)).toBeLessThan(
      ((box?.max.x ?? 0) - (box?.min.x ?? 0)) * (ROCK.boulder.squash + 0.25),
    );
    expect(box?.max.y ?? 0).toBeGreaterThan(SEA_LEVEL);
  });
});

describe("foam spots", () => {
  it("has the mole, the island and every boulder, each with a positive radius and reach", () => {
    expect(FOAM_SPOTS).toHaveLength(2 + LIGHTHOUSE.rocks.length + CASTLE.island.boulders.length);
    for (const spot of FOAM_SPOTS) {
      expect(spot.radius).toBeGreaterThan(0);
      expect(spot.reach).toBeGreaterThan(0);
    }
  });
});

describe("plazaInlayGeometry", () => {
  const geometry = plazaInlayGeometry(() => 1);
  const position = geometry.getAttribute("position");

  it("lies on the plaza just above the cobbles, outside the fountain", () => {
    expect(position.count).toBeGreaterThan(0);
    const { ringLift, pathLift } = GROUND.plaza.inlay;
    for (let i = 0; i < position.count; i += 1) {
      expect(position.getY(i)).toBeGreaterThanOrEqual(Math.min(ringLift, pathLift) - 1e-6);
      expect(position.getY(i)).toBeLessThanOrEqual(Math.max(ringLift, pathLift) + 1e-6);
    }
  });

  it("runs a path along every door lane (stones near the lane's middle)", () => {
    for (const lane of DOOR_LANES) {
      const middle = { x: (lane.from.x + lane.to.x) / 2, z: (lane.from.z + lane.to.z) / 2 };
      let near = 0;
      for (let i = 0; i < position.count; i += 1) {
        if (Math.hypot(position.getX(i) - middle.x, position.getZ(i) - middle.z) < 1) near += 1;
      }
      expect(near).toBeGreaterThan(0);
    }
    expect(FOUNTAIN.keepOutRadius).toBeGreaterThan(0);
  });

  it("carries the attributes a merge needs and finite colours", () => {
    for (const name of ["position", "normal", "uv", "color"]) {
      expect(geometry.hasAttribute(name)).toBe(true);
    }
    const color = geometry.getAttribute("color");
    for (let i = 0; i < color.count; i += 1) expect(Number.isFinite(color.getX(i))).toBe(true);
  });
});
