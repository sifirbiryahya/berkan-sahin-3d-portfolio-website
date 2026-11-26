/**
 * Names of the fun fair (stage 12F, docs/adr/0019 and 0020), apart from the layout so that the UI
 * (the "Aletler" menu and the status line) reads them without pulling in the ride numbers and the
 * ground plan. Plain data with no imports.
 */

/** The three rides, by id (the id of a `{ kind: "ride" }` target and of the usable). */
export const RIDE_IDS = ["wheel", "carousel", "ship"] as const;
export type RideId = (typeof RIDE_IDS)[number];

export function isRideId(value: string): value is RideId {
  return (RIDE_IDS as readonly string[]).includes(value);
}

/** Turkish names of the rides, said in the status and the "Aletler" menu. */
export const RIDE_LABELS: Record<RideId, string> = {
  wheel: "Dönme dolap",
  carousel: "Atlı karınca",
  ship: "Gondol",
};

/** The test probe clicks a ride this high over the middle of its first click volume (metres). */
export const RIDE_PROBE_HEIGHT_M: Record<RideId, number> = { wheel: 3, carousel: 1.5, ship: 3 };

/** Names of the fun fair's objects in the built scene (the groups and meshes tests and the driver look up). */
export const LUNAPARK_NAMES = {
  group: "lunapark:group",
  flat: "lunapark:flat",
  /** Standing steel, chrome and brass (stage 15E'): the legs and frames, the lanterns and the roller coaster. */
  metal: "lunapark:metal",
  /** The textured Poly Haven props (drums, crates, dartboards), drawn with the atlas of the group `lunapark`. */
  atlas: "lunapark:atlas",
  bulbs: "lunapark:bulbs",
  wheel: "lunapark:wheel",
  wheelBulbs: "lunapark:wheel-bulbs",
  cabins: "lunapark:cabins",
  carousel: "lunapark:carousel",
  carouselBulbs: "lunapark:carousel-bulbs",
  carouselMetal: "lunapark:carousel-metal",
  horses: "lunapark:horses",
  ship: "lunapark:ship",
  shipMetal: "lunapark:ship-metal",
  /** The bulbs along the ship's gunwales (glass, swinging with the ship; stage 15F). */
  shipBulbs: "lunapark:ship-bulbs",
  /** The pivots the moving meshes hang on (the ride driver turns them). */
  pivot: {
    wheel: "lunapark:wheel:pivot",
    carousel: "lunapark:carousel:pivot",
    ship: "lunapark:ship:pivot",
  },
  /** The hub the cabins are placed relative to (it stays upright; only the cabins' places change). */
  wheelHub: "lunapark:wheel:hub",
} as const;

/** The seat ids of the fun fair's benches start with this. */
export const LUNAPARK_BENCH_SEAT_PREFIX = "lunapark-bench:";

export function lunaparkBenchSeatId(id: string): string {
  return `${LUNAPARK_BENCH_SEAT_PREFIX}${id}`;
}
