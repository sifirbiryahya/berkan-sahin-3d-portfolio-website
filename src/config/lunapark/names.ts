/**
 * Names of the fun fair (stage 12F, docs/adr/0019 and 0020), apart from the layout so that the UI
 * (the "Aletler" menu and the status line) reads them without pulling in the ride numbers and the
 * ground plan. Plain data with no imports.
 */

/** The rides, by id (the id of a `{ kind: "ride" }` target and of the usable). */
export const RIDE_IDS = ["wheel", "carousel", "ship", "coaster"] as const;
export type RideId = (typeof RIDE_IDS)[number];

export function isRideId(value: string): value is RideId {
  return (RIDE_IDS as readonly string[]).includes(value);
}

/** Turkish names of the rides, said in the status and the "Aletler" menu. */
export const RIDE_LABELS: Record<RideId, string> = {
  wheel: "Dönme dolap",
  carousel: "Atlı karınca",
  ship: "Gondol",
  coaster: "Hızlı tren",
};

/** The test probe clicks a ride this high over the middle of its first click volume (metres). */
export const RIDE_PROBE_HEIGHT_M: Record<RideId, number> = {
  wheel: 3,
  carousel: 1.5,
  ship: 3,
  coaster: 2.6,
};

/** The bumper cars (stage 18): the visitor drives the red one (a `{ kind: "vehicle" }` target). */
export const BUMPER = {
  id: "bumper",
  /** Turkish name, said in the status and the "Aletler" menu. */
  label: "Çarpışan oto",
} as const;

/** The test probe clicks the arena this high over the visitor's car (metres). */
export const BUMPER_PROBE_HEIGHT_M = 0.6;

/** The test probe clicks the balloon game's stall this high over the ground (metres). */
export const BALLOON_PROBE_HEIGHT_M = 1.4;

/** Names of the fun fair's objects in the built scene (the groups and meshes tests and the driver look up). */
export const LUNAPARK_NAMES = {
  group: "lunapark:group",
  flat: "lunapark:flat",
  /** Standing steel, chrome and brass: the ship's frames, the lanterns, the entrance's masts. */
  metal: "lunapark:metal",
  /** Everything standing that comes from a model with a picture (stage 18), drawn with the atlas of the group `fair`. */
  atlas: "lunapark:atlas",
  bulbs: "lunapark:bulbs",
  /** The cabins' instances. */
  cabins: "lunapark:cabins",
  /** The horses' instances: one mesh for each kind of horse, numbered (`horseMeshName`). */
  horses: "lunapark:horses",
  /** The roller coaster's cars. */
  cars: "lunapark:coaster-cars",
  /** The bumper cars: one mesh for each colour (`bumperMeshName`). */
  bumpers: "lunapark:bumper-cars",
  /** The balloon game: the balloons on the wall, the dart in the air and the bears that were won. */
  balloons: "lunapark:balloons",
  dart: "lunapark:dart",
  prizes: "lunapark:prizes",
  /** The pivots the moving meshes hang on (the ride driver turns them). */
  pivot: {
    wheel: "lunapark:wheel:pivot",
    carousel: "lunapark:carousel:pivot",
    ship: "lunapark:ship:pivot",
    coaster: "lunapark:coaster:pivot",
  },
  /** The hub the cabins are placed relative to (it stays upright; only the cabins' places change). */
  wheelHub: "lunapark:wheel:hub",
} as const;

/** What a ride's moving meshes are drawn with; a ride has one mesh of each it needs. */
export const RIDE_MESH_PARTS = ["flat", "metal", "atlas", "bulbs"] as const;
export type RideMeshPart = (typeof RIDE_MESH_PARTS)[number];

/** The name of a ride's moving mesh. */
export function rideMeshName(rideId: RideId, part: RideMeshPart): string {
  return `lunapark:${rideId}-${part}`;
}

/** The name of the mesh that draws the horses of `kind` (0 the first ring's). */
export function horseMeshName(kind: number): string {
  return `${LUNAPARK_NAMES.horses}:${kind}`;
}

/** The name of the mesh that draws the bumper cars of a colour. */
export function bumperMeshName(color: string): string {
  return `${LUNAPARK_NAMES.bumpers}:${color}`;
}

/** The seat ids of the fun fair's benches start with this. */
export const LUNAPARK_BENCH_SEAT_PREFIX = "lunapark-bench:";

export function lunaparkBenchSeatId(id: string): string {
  return `${LUNAPARK_BENCH_SEAT_PREFIX}${id}`;
}
