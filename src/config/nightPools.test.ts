import { describe, expect, it } from "vitest";

import { DISTRICTS, boxContains, type GroundBox } from "./districts";
import { GYM_FLOODLIGHTS, gymFloodlightSpots, hallFloodlightSpots } from "./gym/floodlights";
import { GYM_AWNING, GYM_HALL, awningBulbs } from "./gym/hall";
import { GYM_PLATFORM } from "./gym/layout";
import { CAROUSEL } from "./lunapark/carousel";
import { LIGHT_POSTS, LIGHT_STRINGS, LUNAPARK_LANTERNS } from "./lunapark/decor";
import { LUNAPARK_PATH } from "./lunapark/paths";
import { FAIR_PLACES } from "./lunapark/places";
import { BED_STYLE, GARDEN_FLOWER_BEDS } from "./garden/beds";
import { FIRE_PIT, GARDEN_DECK } from "./garden/camp";
import { GARDEN_LAMPS } from "./garden/lamps";
import { ROSE_BEDS, roseBedCenters } from "./garden/roses";
import { GARDEN_BENCH, GARDEN_BENCHES } from "./garden/structures";
import { GARDEN_POND } from "./garden/water";
import {
  NIGHT_POOLS,
  gardenPoolSpots,
  gymPoolSpots,
  lunaparkPoolSpots,
  parkPoolSpots,
  pierPoolSpots,
  type PoolSpot,
} from "./nightPools";
import { PARK_LAMPS } from "./park/decor";
import { PIER_DECK, PIER_HEAD, PIER_LAMPS, PIER_TOP_Y } from "./pier";
import { GROUND_Y } from "./world";

const LOW_TIER_SCALE = 0.5;
/** A pool's middle may sit on the edge of its clip box, no farther out. */
const EDGE_TOLERANCE_M = 1e-6;
/** Besides the strings, lanterns and placed models: the three rides, the entrance and the arrival. */
const BASE_POOLS = 5;
/** No pool may be this bright at its middle: the light path would blow out. */
const MAX_PEAK = 0.6;
/** The least light a point of the machine hall's open floor gets (the pools' own scale). */
const MIN_HALL_LIGHT = 0.05;
/** The farthest a pool laid on a raised bed is moved south, to lie on the bed on the screen. */
const MAX_VIEW_SHIFT_M = 1;

/** The pools' light added up on one point of the ground, by the shader's falloff (no clip feather). */
function lightAt(spots: readonly PoolSpot[], x: number, z: number): number {
  return spots.reduce((sum, spot) => {
    if (!middleInside({ x, z }, spot.clip)) return sum;
    const d = Math.min(1, Math.hypot((x - spot.x) / spot.radiusX, (z - spot.z) / spot.radiusZ));
    const fade = 1 - d * d * (3 - 2 * d);
    return sum + spot.strength * fade ** NIGHT_POOLS.falloffPower;
  }, 0);
}

function middleInside(spot: { x: number; z: number }, box: GroundBox): boolean {
  return (
    spot.x >= box.minX - EDGE_TOLERANCE_M &&
    spot.x <= box.maxX + EDGE_TOLERANCE_M &&
    spot.z >= box.minZ - EDGE_TOLERANCE_M &&
    spot.z <= box.maxZ + EDGE_TOLERANCE_M
  );
}

describe("the pier's light pools", () => {
  const spots = pierPoolSpots();

  it("lie under the lamp posts, one each, at the deck's height", () => {
    expect(spots).toHaveLength(PIER_LAMPS.length);
    PIER_LAMPS.forEach((lamp, index) => {
      expect(spots[index]).toMatchObject({ x: lamp.x, z: lamp.z });
      expect(spots[index]?.y).toBeCloseTo(PIER_TOP_Y + NIGHT_POOLS.pier.lift);
    });
  });

  it("light only the lamps the low tier builds", () => {
    const low = pierPoolSpots(LOW_TIER_SCALE);
    expect(low).toHaveLength(PIER_LAMPS.filter((lamp) => lamp.essential).length);
    expect(low.length).toBeLessThan(spots.length);
  });

  it("are cut off at the water's edge: the clip is the deck out to the end of the head", () => {
    for (const spot of spots) {
      expect(spot.clip).toEqual(NIGHT_POOLS.pier.clip);
      expect(middleInside(spot, spot.clip)).toBe(true);
    }
    expect(NIGHT_POOLS.pier.clip.minZ).toBe(PIER_DECK.minZ);
    expect(NIGHT_POOLS.pier.clip.maxZ).toBe(PIER_DECK.maxZ);
    expect(NIGHT_POOLS.pier.clip.maxX).toBe(PIER_HEAD.maxX);
  });
});

describe("the fun fair's light pools", () => {
  const spots = lunaparkPoolSpots();
  const bounds = DISTRICTS.lunapark.bounds;

  it("lie under every lantern", () => {
    for (const lantern of LUNAPARK_LANTERNS) {
      expect(
        spots.some((spot) => spot.x === lantern.x && spot.z === lantern.z),
        lantern.id,
      ).toBe(true);
    }
  });

  it("lie along every string of bulbs, between its two posts", () => {
    for (const string of LIGHT_STRINGS) {
      const from = LIGHT_POSTS.find((post) => post.id === string.from);
      const to = LIGHT_POSTS.find((post) => post.id === string.to);
      if (!from || !to) throw new Error(`the string ${string.id} has no posts`);
      const box: GroundBox = {
        minX: Math.min(from.x, to.x),
        maxX: Math.max(from.x, to.x),
        minZ: Math.min(from.z, to.z),
        maxZ: Math.max(from.z, to.z),
      };
      expect(spots.filter((spot) => middleInside(spot, box)).length, string.id).toBeGreaterThan(0);
    }
  });

  it("lie under the carousel, the wheel, the ship, the entrance and in front of every lit stall", () => {
    expect(spots.some((spot) => spot.x === CAROUSEL.center.x && spot.z === CAROUSEL.center.z)).toBe(
      true,
    );
    expect(spots.length).toBeGreaterThanOrEqual(
      LIGHT_STRINGS.length +
        LUNAPARK_LANTERNS.length +
        FAIR_PLACES.filter((place) => place.light).length +
        BASE_POOLS,
    );
  });

  it("hang fewer string pools on the low tier (only the essential strings are hung)", () => {
    const low = lunaparkPoolSpots(LOW_TIER_SCALE);
    expect(low.length).toBeLessThan(spots.length);
    expect(low.length).toBeGreaterThan(LUNAPARK_LANTERNS.length);
  });

  it("stay inside the district, clipped to it", () => {
    for (const spot of spots) {
      expect(boxContains(bounds, spot)).toBe(true);
      expect(spot.clip).toEqual(bounds);
    }
  });

  it("keep every pool dim enough not to blow out the light path", () => {
    for (const spot of spots) expect(spot.strength).toBeLessThan(MAX_PEAK);
  });

  it("lie over the paths' kerbs, which are lit like the path beside them", () => {
    const kerbTop = GROUND_Y + LUNAPARK_PATH.kerb.heightM;
    for (const spot of spots) expect(spot.y).toBeGreaterThan(kerbTop);
  });
});

describe("the gym's light pools", () => {
  const spots = gymPoolSpots();

  it("has a floodlight mast on each corner of the platform", () => {
    const posts = gymFloodlightSpots();
    expect(posts).toHaveLength(4);
    const { minX, maxX, minZ, maxZ } = GYM_PLATFORM.box;
    for (const post of posts) {
      expect([minX, maxX]).toContain(post.x);
      expect([minZ, maxZ]).toContain(post.z);
    }
    expect(GYM_FLOODLIGHTS.essential).toBe(true);
  });

  it("throws one pool from each mast onto the rubber, one in front of the gate sign, one under each awning bulb, one from each mast of the hall, the hall's wash, one in the middle of the platform and one at its south opening", () => {
    const floods = gymFloodlightSpots().length;
    const bulbs = awningBulbs();
    const { atX, rows } = NIGHT_POOLS.gym.hallWash;
    expect(spots).toHaveLength(
      floods + 1 + bulbs.length + hallFloodlightSpots().length + atX.length * rows + 2,
    );
    for (const spot of spots.slice(0, floods)) {
      expect(middleInside(spot, GYM_PLATFORM.box)).toBe(true);
      expect(spot.clip).toEqual(GYM_PLATFORM.box);
    }
    expect(spots[floods]?.clip).toEqual(DISTRICTS.gym.bounds);
    for (const spot of spots.slice(floods + 1, -2)) {
      expect(middleInside(spot, GYM_HALL.box)).toBe(true);
      expect(spot.clip).toEqual(GYM_HALL.box);
    }
    const { minX, maxX, minZ, maxZ } = GYM_PLATFORM.box;
    expect(spots.at(-2)).toMatchObject({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 });
    expect(spots.at(-2)?.clip).toEqual(GYM_PLATFORM.box);
    const { south } = GYM_PLATFORM.openings;
    expect(spots.at(-1)).toMatchObject({ x: (south.from + south.to) / 2, z: maxZ });
  });

  it("lights the machine hall evenly: no black patches between the pools, none blown out", () => {
    const { minX, maxX, minZ, maxZ } = GYM_HALL.box;
    // East of the awning: what the camera sees of the hall's floor.
    for (let x = GYM_AWNING.eastX + 1; x <= maxX - 1; x += 1) {
      for (let z = minZ + 1; z <= maxZ - 1; z += 1) {
        const light = lightAt(spots, x, z);
        expect(light, `at ${x}, ${z}`).toBeGreaterThan(MIN_HALL_LIGHT);
        expect(light, `at ${x}, ${z}`).toBeLessThan(MAX_PEAK);
      }
    }
    expect(minX).toBeLessThan(GYM_AWNING.eastX);
  });
});

describe("the park's light pools (stage 15 QA)", () => {
  const spots = parkPoolSpots();

  it("lie under every lamp post, one each, derived from the lamp config", () => {
    expect(spots).toHaveLength(PARK_LAMPS.length);
    PARK_LAMPS.forEach((lamp, index) => {
      expect(spots[index]).toMatchObject({ x: lamp.x, z: lamp.z });
    });
  });

  it("light only the lamps the low tier builds", () => {
    const low = parkPoolSpots(LOW_TIER_SCALE);
    expect(low).toHaveLength(PARK_LAMPS.filter((lamp) => lamp.essential).length);
    expect(low.length).toBeGreaterThan(0);
    expect(low.length).toBeLessThan(spots.length);
  });

  it("stay inside the park, clipped to it, and dim enough not to blow out", () => {
    for (const spot of spots) {
      expect(boxContains(DISTRICTS.park.bounds, spot)).toBe(true);
      expect(spot.clip).toEqual(DISTRICTS.park.bounds);
      expect(spot.strength).toBeLessThan(MAX_PEAK);
    }
  });
});

describe("the garden's fire pit pool (stage 15 QA)", () => {
  const spots = gardenPoolSpots();

  it("lies on the deck under the fire pit, clipped to the deck's boards", () => {
    expect(spots.length).toBeGreaterThan(1 + GARDEN_LAMPS.length);
    expect(spots[0]).toMatchObject({ x: FIRE_PIT.at.x, z: FIRE_PIT.at.z });
    expect(spots[0]?.y).toBeGreaterThan(GARDEN_DECK.height);
    expect(spots[0]?.clip).toEqual(GARDEN_DECK.box);
    expect(middleInside(spots[0] ?? { x: 0, z: 0 }, GARDEN_DECK.box)).toBe(true);
  });

  it("is warmer and stronger than a lamp's pool but still below the blow-out limit", () => {
    const [spot] = spots;
    expect(spot?.strength ?? 0).toBeGreaterThan(NIGHT_POOLS.park.lamp.strength);
    expect(spot?.strength ?? 1).toBeLessThan(MAX_PEAK + EDGE_TOLERANCE_M);
  });
});

describe("the garden's lamp pools", () => {
  it("lie under every lamp post, clipped to the garden and dim enough not to blow out", () => {
    const [, ...lamps] = gardenPoolSpots();
    GARDEN_LAMPS.forEach((lamp, index) => {
      const spot = lamps[index];
      expect(spot, lamp.id).toMatchObject({ x: lamp.x, z: lamp.z });
      expect(boxContains(DISTRICTS.garden.bounds, lamp), lamp.id).toBe(true);
      expect(spot?.clip, lamp.id).toEqual({ ...DISTRICTS.garden.bounds, ...lamp.clip });
      expect(spot?.strength ?? 1, lamp.id).toBeLessThan(MAX_PEAK);
    });
  });
});

describe("the garden's raised beds beside a lamp", () => {
  const onBeds = gardenPoolSpots().slice(1 + GARDEN_LAMPS.length);
  const flowerTop = BED_STYLE.kerb.height + BED_STYLE.soil.thickness + BED_STYLE.mound.height.max;
  const roseTop = ROSE_BEDS.kerbHeight + ROSE_BEDS.soil.thickness;
  const beds = [
    ...GARDEN_FLOWER_BEDS.map((bed) => ({ ...bed, top: flowerTop })),
    ...roseBedCenters().map((center, index) => ({
      id: `rose-${index}`,
      center,
      width: ROSE_BEDS.width,
      depth: ROSE_BEDS.depth,
      top: roseTop,
    })),
  ];

  it("get each lamp's pool again on their tops, which the pool on the ground cannot reach", () => {
    for (const bed of beds) {
      for (const lamp of GARDEN_LAMPS) {
        const nearest = Math.hypot(
          Math.max(0, Math.abs(lamp.x - bed.center.x) - bed.width / 2),
          Math.max(0, Math.abs(lamp.z - bed.center.z) - bed.depth / 2),
        );
        const spot = onBeds.find(
          (entry) =>
            entry.x === lamp.x &&
            entry.z >= lamp.z &&
            entry.z < lamp.z + MAX_VIEW_SHIFT_M &&
            middleInside(bed.center, entry.clip),
        );
        if (nearest >= NIGHT_POOLS.garden.lamp.radius) continue;
        expect(spot, `${bed.id} by ${lamp.id}`).toBeDefined();
        expect(spot?.y ?? 0, bed.id).toBeGreaterThan(GROUND_Y + bed.top);
      }
    }
    expect(onBeds.length).toBeGreaterThan(0);
  });

  it("are clipped to the bed and no wider than the fade at its edge", () => {
    const margin = NIGHT_POOLS.clipFeatherM / 2 + EDGE_TOLERANCE_M;
    for (const spot of onBeds) {
      const bed = beds.find((entry) => middleInside(entry.center, spot.clip));
      expect(bed).toBeDefined();
      expect(spot.clip.maxX - spot.clip.minX).toBeLessThanOrEqual((bed?.width ?? 0) + 2 * margin);
      expect(spot.clip.maxZ - spot.clip.minZ).toBeLessThanOrEqual((bed?.depth ?? 0) + 2 * margin);
    }
  });
});

describe("the pond's lamp", () => {
  const lamp = GARDEN_LAMPS.find((entry) => entry.id === "pond");
  const bench = GARDEN_BENCHES.find((entry) => entry.id === "pond");

  it("throws no light on the water", () => {
    const { center, radiusZ } = GARDEN_POND.oval;
    expect(lamp?.clip?.minZ).toBeGreaterThanOrEqual(center.z + radiusZ);
  });

  it("stands beside the bench, not in the view of who sits on it", () => {
    expect(Math.abs((lamp?.x ?? 0) - (bench?.x ?? 0))).toBeGreaterThan(GARDEN_BENCH.length / 2);
  });
});

describe("the night pools' settings", () => {
  it("draw nothing below a small share of night (no draw call by day)", () => {
    expect(NIGHT_POOLS.visibleFrom).toBeGreaterThan(0);
    expect(NIGHT_POOLS.visibleFrom).toBeLessThan(0.1);
  });

  it("keep the flicker subtle", () => {
    expect(NIGHT_POOLS.flicker.amplitude).toBeLessThanOrEqual(0.1);
  });
});
