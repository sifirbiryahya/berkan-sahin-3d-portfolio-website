import { describe, expect, it } from "vitest";

import { DISTRICTS, boxContains, type GroundBox } from "./districts";
import { GYM_FLOODLIGHTS, gymFloodlightSpots } from "./gym/floodlights";
import { GYM_PLATFORM } from "./gym/layout";
import { CAROUSEL } from "./lunapark/carousel";
import { LIGHT_POSTS, LIGHT_STRINGS } from "./lunapark/decor";
import { LUNAPARK_LANTERNS } from "./lunapark/props";
import { NIGHT_POOLS, gymPoolSpots, lunaparkPoolSpots, pierPoolSpots } from "./nightPools";
import { PIER_DECK, PIER_HEAD, PIER_LAMPS, PIER_TOP_Y } from "./pier";

const LOW_TIER_SCALE = 0.5;
/** A pool's middle may sit on the edge of its clip box, no farther out. */
const EDGE_TOLERANCE_M = 1e-6;
/** Strings and lanterns are not the only pools of the fun fair: the three rides and the three fronts add six. */
const BASE_POOLS = 6;
/** No pool may be this bright at its middle: the light path would blow out. */
const MAX_PEAK = 0.6;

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

  it("lie under the carousel, the wheel, the ship, the entrance, the booth and the dart stall", () => {
    expect(spots.some((spot) => spot.x === CAROUSEL.center.x && spot.z === CAROUSEL.center.z)).toBe(
      true,
    );
    expect(spots.length).toBeGreaterThanOrEqual(
      LIGHT_STRINGS.length + LUNAPARK_LANTERNS.length + BASE_POOLS,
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

  it("throws one pool from each mast onto the rubber, and one in front of the gate sign", () => {
    expect(spots).toHaveLength(gymFloodlightSpots().length + 1);
    for (const spot of spots.slice(0, -1)) {
      expect(middleInside(spot, GYM_PLATFORM.box)).toBe(true);
      expect(spot.clip).toEqual(GYM_PLATFORM.box);
    }
    expect(spots[spots.length - 1]?.clip).toEqual(DISTRICTS.gym.bounds);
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
