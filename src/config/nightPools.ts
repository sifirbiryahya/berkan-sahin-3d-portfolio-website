import { degToRad, pointAhead } from "@/lib/geometry";

import { CAMERA } from "./camera";
import { GYM_DISTRICT } from "./districts/gym";
import { LUNAPARK_DISTRICT } from "./districts/lunapark";
import { PARK_DISTRICT } from "./districts/park";
import type { GroundBox } from "./districts/types";
import { GARDEN_DISTRICT } from "./districts/garden";
import { BED_STYLE, GARDEN_FLOWER_BEDS } from "./garden/beds";
import { FIRE_PIT, GARDEN_DECK } from "./garden/camp";
import { GARDEN_LAMPS } from "./garden/lamps";
import { ROSE_BEDS, roseBedCenters } from "./garden/roses";
import { GYM_GATE_SIGN } from "./gym/decor";
import { gymFloodlightSpots, hallFloodlightSpots, type GymFloodlightSpot } from "./gym/floodlights";
import { GYM_HALL, awningBulbs } from "./gym/hall";
import { GYM_PLATFORM } from "./gym/layout";
import { BUMPER_CENTER } from "./lunapark/bumper";
import { CAROUSEL } from "./lunapark/carousel";
import { LIGHT_POSTS, LIGHT_STRINGS, LUNAPARK_ARCH, LUNAPARK_LANTERNS } from "./lunapark/decor";
import { FAIR_PLACES } from "./lunapark/places";
import { SHIP, SHIP_PLATFORM } from "./lunapark/ship";
import { WHEEL } from "./lunapark/wheel";
import { PALETTE } from "./palette";
import { PARK_LAMPS } from "./park/decor";
import { PIER_DECK, PIER_HEAD, PIER_LAMPS, PIER_TOP_Y } from "./pier";
import { GROUND_Y } from "./world";

/**
 * Fake light on the ground at night (stage 15F): a soft amber disc under every lamp, bulb string
 * and ride base of the pier, the fun fair and the gym. Each district draws all of its pools as one
 * instanced mesh on the shared `nightPool` material (additive, no real light, nothing drawn by
 * day). Plain data: the spots are derived from the lamp, bulb and ride configs, so a moved lamp
 * moves its pool. Metres, sRGB hex colours; a pool's `strength` is its peak brightness.
 */

/** One pool: a soft ellipse lying on the ground at `y`, cut off at the `clip` box (never over water or beyond a floor). */
export interface PoolSpot {
  x: number;
  y: number;
  z: number;
  /** Half the pool's size along x and along z. */
  radiusX: number;
  radiusZ: number;
  strength: number;
  clip: GroundBox;
}

/** The districts that have a pool mesh. */
export type PoolDistrictId = "pier" | "lunapark" | "gym" | "park" | "garden";

/** Names of the three pool meshes in the built scene. */
export const NIGHT_POOL_NAMES: Readonly<Record<PoolDistrictId, string>> = {
  pier: "pier:light-pools",
  lunapark: "lunapark:light-pools",
  gym: "gym:light-pools",
  park: "park:light-pools",
  garden: "garden:light-pools",
};

export const NIGHT_POOLS = {
  /** Below this share of night (the time of day's `night`) the pools are not drawn at all: no draw call by day. */
  visibleFrom: 0.01,
  /** Warm amber, the glow of the lamps and bulbs. */
  color: PALETTE.amberBulb,
  /** The falloff from the middle to the edge: `(1 - smoothstep(0, 1, d)) ^ power` (2 is a soft pool with no visible rim). */
  falloffPower: 2.4,
  /** A pool fades out over this many metres at its clip box's edge. */
  clipFeatherM: 0.5,
  /** Pushes the pools towards the camera in the depth buffer, so the ground under them never shows through. */
  depthOffset: -2,
  /** The light's slow flicker: share of the strength and speed (radians per second); none under reduced motion. */
  flicker: {
    amplitude: 0.05,
    speedRadS: 1.7,
    /**
     * Every pool flickers out of step with its neighbours: its phase (radians) is its x and z
     * position times these (per metre), so the pools of a string do not pulse together.
     */
    phasePerMetre: { x: 0.7, z: 1.3 },
  },

  pier: {
    /** Pools lie this far over the deck's top. */
    lift: 0.03,
    lamp: { radius: 2.6, strength: 0.65 },
    /** The deck's outline, extended to the head's end: the pools stop at the water's edge. */
    clip: { ...PIER_DECK, maxX: PIER_HEAD.maxX } satisfies GroundBox,
  },

  lunapark: {
    /** Over the paths' kerbs: a pool under their tops left them black beside a lit path. */
    lift: 0.1,
    /** Under each string of bulbs: one pool for every `spacingM` of its length. */
    strings: { spacingM: 3.5, radius: 3.4, strength: 0.25 },
    /** Under each standing lantern. */
    lantern: { radius: 3, strength: 0.5 },
    /** The ride bases: the wheel's (long along its face), the carousel's and the ship's platform. */
    wheel: { radiusX: 9.5, radiusZ: 5.5, strength: 0.3, frontM: 3 },
    carousel: { radius: 12.5, strength: 0.34 },
    ship: { radiusX: 7.5, radiusZ: 4.6, strength: 0.32 },
    /** Over the bumper cars' floor (its radius along x and z). */
    arena: { radiusX: 10.1, radiusZ: 8, strength: 0.24 },
    /** Under the entrance sign, on the gate's inner side. */
    entrance: { radiusX: 8, radiusZ: 4.4, strength: 0.34, frontM: 3.6 },
    /** Round the point where the visitor arrives. */
    arrival: { radius: 7, strength: 0.34 },
    /** In front of the tent, the fun house, the booths, stalls and carts (their `light` in `FAIR_PLACES`). */
    place: { strength: 0.42 },
    clip: LUNAPARK_DISTRICT.bounds,
  },

  /** Under each lamp post of the park (the low tier builds only the essential ones). */
  park: {
    lift: 0.06,
    lamp: { radius: 4.6, strength: 0.42 },
    clip: PARK_DISTRICT.bounds,
  },

  /**
   * The garden's fire pit throws a warm pool over its deck (clipped to the deck's boards, so it
   * does not float over the grass). Warmer and stronger than a lamp's; the pool's own slow flicker
   * (it stops under reduced motion) is the fire's.
   */
  garden: {
    /** The pool lies this far over the deck's top. */
    lift: 0.02,
    firePit: { radius: 4.6, strength: 0.6 },
    clip: GARDEN_DECK.box satisfies GroundBox,
    /** Under each lamp post, over the gravel and the grass. */
    lamp: { lift: 0.08, radius: 4.6, strength: 0.42, clip: GARDEN_DISTRICT.bounds },
    /**
     * The raised beds hide the pool on the ground: each lamp's pool is laid again over the beds it
     * reaches, this far above their tops (the mound, or the rose beds' soil).
     */
    bedLift: 0.02,
  },

  gym: {
    lift: 0.04,
    /** Each floodlight throws its pool this far from its post towards the middle of the platform. */
    flood: { radius: 7, strength: 0.4, throwM: 5 },
    /** Where the four beams meet, in the middle of the platform: the floor between the pools was black. */
    platformMiddle: { radius: 9, strength: 0.36 },
    /** The south opening of the platform, where the character arrives. */
    platformSouth: { radius: 5.5, strength: 0.32, clip: GYM_DISTRICT.bounds },
    /** In front of the gate sign's board (south of it, on the sand). */
    gate: { radiusX: 5.5, radiusZ: 3.4, strength: 0.34, frontM: 3.4 },
    /** The floodlights' pools are clipped to the platform's rubber. */
    clip: GYM_PLATFORM.box,
    /** Under each bulb of the machine hall's awning (stage 16C), clipped to the hall's rubber. */
    hall: { radius: 4, strength: 0.25, clip: GYM_HALL.box },
    /** The hall's floodlights: thrown further, over the open rows of machines (stage 16G). */
    hallFlood: { radius: 7.5, strength: 0.1, throwM: 7, clip: GYM_HALL.box },
    /**
     * The hall's even wash: wide soft pools in two columns (`atX`, world x) of `rows` each along
     * the hall, so the machines' floor is lit all over and not in patches between the lamps.
     */
    hallWash: { atX: [7.5, 15.5], rows: 3, radius: 9, strength: 0.25 },
  },
} as const;

/** A round pool. */
function round(
  at: { x: number; z: number },
  y: number,
  radius: number,
  strength: number,
  clip: GroundBox,
): PoolSpot {
  return { x: at.x, y, z: at.z, radiusX: radius, radiusZ: radius, strength, clip };
}

/** A pool under each built lamp post of the pier (the low tier builds only the `essential` ones). */
export function pierPoolSpots(foliageScale = 1): PoolSpot[] {
  const { lift, lamp, clip } = NIGHT_POOLS.pier;
  return PIER_LAMPS.filter((post) => post.essential || foliageScale >= 1).map((post) =>
    round(post, PIER_TOP_Y + lift, lamp.radius, lamp.strength, clip),
  );
}

/**
 * The fun fair's pools: under the strings of bulbs (the same strings the builder hangs, so the low
 * tier's half of them lights half the path), under the lanterns, at the ride bases and the entrance
 * sign, and in front of the placed models that have a light.
 */
export function lunaparkPoolSpots(foliageScale = 1): PoolSpot[] {
  const { lift, strings, lantern, wheel, carousel, ship, entrance, arrival, place, clip } =
    NIGHT_POOLS.lunapark;
  const y = GROUND_Y + lift;
  const spots: PoolSpot[] = [];
  for (const string of LIGHT_STRINGS) {
    if (!string.essential && foliageScale < 1) continue;
    const from = LIGHT_POSTS.find((post) => post.id === string.from);
    const to = LIGHT_POSTS.find((post) => post.id === string.to);
    if (!from || !to) continue;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const count = Math.max(1, Math.round(length / strings.spacingM));
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const at = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
      spots.push(round(at, y, strings.radius, strings.strength, clip));
    }
  }
  for (const post of LUNAPARK_LANTERNS) {
    spots.push(round(post, y, lantern.radius, lantern.strength, clip));
  }
  spots.push({
    x: WHEEL.center.x,
    y,
    z: WHEEL.center.z + wheel.frontM,
    radiusX: wheel.radiusX,
    radiusZ: wheel.radiusZ,
    strength: wheel.strength,
    clip,
  });
  spots.push(round(CAROUSEL.center, y, carousel.radius, carousel.strength, clip));
  spots.push({
    x: SHIP.center.x,
    y,
    z: SHIP_PLATFORM.z,
    radiusX: ship.radiusX,
    radiusZ: ship.radiusZ,
    strength: ship.strength,
    clip,
  });
  const { arena } = NIGHT_POOLS.lunapark;
  spots.push({
    x: BUMPER_CENTER.x,
    y,
    z: BUMPER_CENTER.z,
    radiusX: arena.radiusX,
    radiusZ: arena.radiusZ,
    strength: arena.strength,
    clip,
  });
  spots.push({
    x: LUNAPARK_ARCH.x,
    y,
    z: LUNAPARK_ARCH.z + entrance.frontM,
    radiusX: entrance.radiusX,
    radiusZ: entrance.radiusZ,
    strength: entrance.strength,
    clip,
  });
  spots.push(round(LUNAPARK_DISTRICT.arrival, y, arrival.radius, arrival.strength, clip));
  for (const { x, z, yawDeg, light } of FAIR_PLACES) {
    if (!light) continue;
    const at = pointAhead({ x, y, z }, yawDeg, light.frontM);
    spots.push(round(at, y, light.radiusM, place.strength, clip));
  }
  return spots;
}

/** One pool for each mast, thrown from its corner towards the middle of the floor it lights. */
function floodPools(
  posts: readonly GymFloodlightSpot[],
  y: number,
  flood: { radius: number; strength: number; throwM: number; clip: GroundBox },
): PoolSpot[] {
  const middle = {
    x: (flood.clip.minX + flood.clip.maxX) / 2,
    z: (flood.clip.minZ + flood.clip.maxZ) / 2,
  };
  return posts.map((post) => {
    const dx = middle.x - post.x;
    const dz = middle.z - post.z;
    const distance = Math.hypot(dx, dz) || 1;
    const throwM = Math.min(flood.throwM, distance);
    const at = { x: post.x + (dx / distance) * throwM, z: post.z + (dz / distance) * throwM };
    return round(at, y, flood.radius, flood.strength, flood.clip);
  });
}

/**
 * The gym's pools: one for each floodlight of the platform (clipped to the rubber), one in front of
 * the gate sign's board, one under each bulb of the machine hall's awning, one for each
 * floodlight of the hall and the hall's even wash (all clipped to the hall's rubber); last, the middle of the platform, where the
 * four beams meet, and its south opening.
 */
export function gymPoolSpots(): PoolSpot[] {
  const { lift, flood, platformMiddle, platformSouth, gate, clip, hall, hallFlood, hallWash } =
    NIGHT_POOLS.gym;
  const y = GROUND_Y + lift;
  const spots = floodPools(gymFloodlightSpots(), y, { ...flood, clip });
  spots.push({
    x: GYM_GATE_SIGN.x,
    y,
    z: GYM_DISTRICT.bounds.minZ + gate.frontM,
    radiusX: gate.radiusX,
    radiusZ: gate.radiusZ,
    strength: gate.strength,
    clip: GYM_DISTRICT.bounds,
  });
  for (const bulb of awningBulbs()) {
    spots.push(round(bulb, y, hall.radius, hall.strength, hall.clip));
  }
  spots.push(...floodPools(hallFloodlightSpots(), y, hallFlood));
  const { minZ, maxZ } = GYM_HALL.box;
  for (const x of hallWash.atX) {
    for (let row = 0; row < hallWash.rows; row += 1) {
      const z = minZ + ((maxZ - minZ) * (row + 1 / 2)) / hallWash.rows;
      spots.push(round({ x, z }, y, hallWash.radius, hallWash.strength, GYM_HALL.box));
    }
  }
  const middle = { x: (clip.minX + clip.maxX) / 2, z: (clip.minZ + clip.maxZ) / 2 };
  spots.push(round(middle, y, platformMiddle.radius, platformMiddle.strength, clip));
  const { south } = GYM_PLATFORM.openings;
  const arrival = { x: (south.from + south.to) / 2, z: clip.maxZ };
  spots.push(round(arrival, y, platformSouth.radius, platformSouth.strength, platformSouth.clip));
  return spots;
}

/** A pool under each built lamp post of the park (the low tier builds only the essential ones). */
export function parkPoolSpots(foliageScale = 1): PoolSpot[] {
  const { lift, lamp, clip } = NIGHT_POOLS.park;
  return PARK_LAMPS.filter((post) => post.essential || foliageScale >= 1).map((post) =>
    round(post, GROUND_Y + lift, lamp.radius, lamp.strength, clip),
  );
}

/** The garden's raised beds: where each lies and how high its planted top is. */
function raisedBeds(): { box: GroundBox; rim: number; top: number }[] {
  const boxOf = (center: { x: number; z: number }, width: number, depth: number) => ({
    minX: center.x - width / 2,
    maxX: center.x + width / 2,
    minZ: center.z - depth / 2,
    maxZ: center.z + depth / 2,
  });
  const flowerTop = BED_STYLE.kerb.height + BED_STYLE.soil.thickness + BED_STYLE.mound.height.max;
  const roseTop = ROSE_BEDS.kerbHeight + ROSE_BEDS.soil.thickness;
  return [
    ...GARDEN_FLOWER_BEDS.map((bed) => ({
      box: boxOf(bed.center, bed.width, bed.depth),
      rim: BED_STYLE.kerb.height,
      top: flowerTop,
    })),
    ...roseBedCenters().map((center) => ({
      box: boxOf(center, ROSE_BEDS.width, ROSE_BEDS.depth),
      rim: ROSE_BEDS.kerbHeight,
      top: roseTop,
    })),
  ];
}

/**
 * The follow camera looks north and down (`config/camera.ts`), so a thing this much higher is seen
 * this many times as far north: a pool laid above a bed is moved back south by that.
 */
const VIEW_SHIFT_PER_M =
  1 /
  Math.tan(degToRad((CAMERA.elevationDeg.atMinDistance + CAMERA.elevationDeg.atMaxDistance) / 2));

/**
 * A lamp's pool over the raised beds it reaches: the one on the ground again, at the bed's top, cut
 * to the bed (the cut's fade centred on its edge), and moved south so that on the screen it lies on
 * the bed's kerb.
 */
function bedPools(post: (typeof GARDEN_LAMPS)[number]): PoolSpot[] {
  const { lamp, bedLift } = NIGHT_POOLS.garden;
  const margin = NIGHT_POOLS.clipFeatherM / 2;
  const limit = { ...lamp.clip, ...post.clip };
  return raisedBeds().flatMap(({ box, rim, top }) => {
    const reach = Math.hypot(
      Math.max(box.minX - post.x, 0, post.x - box.maxX),
      Math.max(box.minZ - post.z, 0, post.z - box.maxZ),
    );
    if (reach >= lamp.radius) return [];
    const y = top + bedLift;
    const south = (y - rim) * VIEW_SHIFT_PER_M;
    const clip = {
      minX: Math.max(box.minX - margin, limit.minX),
      maxX: Math.min(box.maxX + margin, limit.maxX),
      minZ: Math.max(box.minZ - margin + south, limit.minZ),
      maxZ: Math.min(box.maxZ + margin + south, limit.maxZ),
    };
    if (clip.minX >= clip.maxX || clip.minZ >= clip.maxZ) return [];
    const at = { x: post.x, z: post.z + south };
    return [round(at, GROUND_Y + y, lamp.radius, lamp.strength, clip)];
  });
}

/** The fire pit's pool on its deck, then one under each lamp post, then theirs on the raised beds. */
export function gardenPoolSpots(): PoolSpot[] {
  const { lift, firePit, clip, lamp } = NIGHT_POOLS.garden;
  return [
    round(FIRE_PIT.at, GARDEN_DECK.height + lift, firePit.radius, firePit.strength, clip),
    ...GARDEN_LAMPS.map((post) =>
      round(post, GROUND_Y + lamp.lift, lamp.radius, lamp.strength, {
        ...lamp.clip,
        ...post.clip,
      }),
    ),
    ...GARDEN_LAMPS.flatMap(bedPools),
  ];
}

/** The pools of a district (the low tier passes a `foliageScale` below 1). */
export function poolSpotsOf(district: PoolDistrictId, foliageScale = 1): PoolSpot[] {
  switch (district) {
    case "pier":
      return pierPoolSpots(foliageScale);
    case "lunapark":
      return lunaparkPoolSpots(foliageScale);
    case "gym":
      return gymPoolSpots();
    case "park":
      return parkPoolSpots(foliageScale);
    case "garden":
      return gardenPoolSpots();
  }
}
