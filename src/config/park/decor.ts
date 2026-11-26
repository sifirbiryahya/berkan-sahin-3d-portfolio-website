/**
 * The park's dressing (stage 12C, docs/adr/0019): benches that face the play areas (they can be
 * sat on), shade trees, lamp posts, bins and a drinking fountain. World coordinates, metres,
 * degrees (a bench's yaw 0 faces south, 180 north, 90 east), sRGB hex colours. On the low quality
 * tier only the `essential` items are built (the benches always are: they are used).
 */

export interface ParkBench {
  id: string;
  x: number;
  z: number;
  yawDeg: number;
}

/** Six benches, each looking at a play area across a path. */
export const PARK_BENCHES: readonly ParkBench[] = [
  { id: "swings", x: -119, z: 65.2, yawDeg: 180 },
  { id: "tower", x: -86.5, z: 65.2, yawDeg: 180 },
  { id: "seesaw", x: -119, z: 83, yawDeg: 180 },
  { id: "sandbox", x: -86.5, z: 83, yawDeg: 180 },
  { id: "west", x: -112, z: 72, yawDeg: 90 },
  { id: "east", x: -93.8, z: 72, yawDeg: -90 },
];

/** Ids of the seats of the park's benches start with this. */
export const PARK_BENCH_SEAT_PREFIX = "park-bench:";

export function parkBenchSeatId(id: string): string {
  return `${PARK_BENCH_SEAT_PREFIX}${id}`;
}

export interface Placed {
  id: string;
  x: number;
  z: number;
  /** Built on every quality tier; the others only above the low one. */
  essential: boolean;
}

/** A shade tree: a trunk and a crown of two lumps. */
export interface ParkTree extends Placed {
  scale: number;
}

export const PARK_TREES: readonly ParkTree[] = [
  { id: "north-west", x: -125.5, z: 66.5, scale: 1.1, essential: true },
  // Not at the slide's foot, south of it: the camera that follows the rider off the slide stands
  // south of the character, and a crown there hid it (`park.test.ts` checks the line of sight).
  { id: "north-east", x: -79.5, z: 63.5, scale: 1, essential: false },
  { id: "south-west", x: -125, z: 88.5, scale: 1.15, essential: false },
  { id: "south-east", x: -81.5, z: 88.5, scale: 1.05, essential: true },
];
// No tree on the south middle: it stood between the camera and the arrival point and hid the
// character and the monkey bars (the camera looks north from behind the arrival).

export const PARK_TREE = {
  trunk: { radiusTop: 0.2, radiusBottom: 0.3, height: 2.6, segments: 6, color: "#6d4c32" },
  /** Two lumps: their radius, height of their centre and sideways offset (all times the tree's scale). */
  crown: [
    { radius: 2.3, y: 4.1, dx: 0, dz: 0, color: "#4f8f45" },
    { radius: 1.7, y: 5, dx: 0.7, dz: -0.4, color: "#5ba14e" },
  ],
  detail: 2,
  /** Radius of the trunk as a navigation obstacle (times the scale). */
  solidRadius: 0.4,
} as const;

export type ParkLamp = Placed;

export const PARK_LAMPS: readonly ParkLamp[] = [
  { id: "main-west", x: -106.2, z: 56, essential: true },
  { id: "main-east", x: -99.8, z: 56, essential: true },
  { id: "ring-north-west", x: -111.4, z: 60.8, essential: false },
  { id: "ring-north-east", x: -95.2, z: 60.8, essential: false },
  { id: "ring-south-west", x: -111.4, z: 83.2, essential: false },
  { id: "ring-south-east", x: -95.2, z: 83.2, essential: false },
];

export const PARK_LAMP = {
  post: { size: 0.14, height: 3.2, color: "#3b4252" },
  base: { size: 0.34, height: 0.25, color: "#6e6a62" },
  head: { size: 0.46, height: 0.5, color: "#e3c47a" },
  cap: { radius: 0.4, height: 0.3, segments: 4, color: "#3b4252" },
  /** Radius of the base as a navigation obstacle. */
  solidRadius: 0.3,
} as const;

export type ParkBin = Placed;

export const PARK_BINS: readonly ParkBin[] = [
  { id: "swings", x: -117.2, z: 65.2, essential: false },
  { id: "tower", x: -84.8, z: 65.2, essential: false },
  { id: "seesaw", x: -117.2, z: 83, essential: false },
  { id: "sandbox", x: -84.8, z: 83, essential: false },
];

/**
 * The bins are navy drums (the Poly Haven `park-drum`, 0.64 m wide); where the model did not load
 * a painted bin of about the same size is drawn. `solidRadius` is the drum's.
 */
export const PARK_BIN = {
  radiusTop: 0.3,
  radiusBottom: 0.27,
  height: 0.93,
  segments: 10,
  color: "#1f3354",
  lid: { height: 0.08, grow: 0.04, color: "#16253d" },
  solidRadius: 0.33,
} as const;

/** A drinking fountain: a stone pedestal with a small basin and a spout. */
export const PARK_FOUNTAIN = {
  at: { x: -103, z: 84.6 },
  pedestal: { size: 0.5, height: 1, color: "#b9b2a2" },
  basin: { size: 0.8, height: 0.14, color: "#a49d8d" },
  spout: { radius: 0.05, height: 0.25, color: "#6f8da6" },
  solidRadius: 0.45,
} as const;

/** A crate of the park: which model (index into `DISTRICT_MODELS.park.crates`), where, and how it is turned. */
export interface ParkCrate {
  id: string;
  model: 0 | 1;
  x: number;
  z: number;
  yawDeg: number;
}

/** Crates by the benches (Poly Haven, stage 15E'); drawn on every tier (they are few, and each one blocks the grid). */
export const PARK_CRATES: readonly ParkCrate[] = [
  { id: "swings", model: 1, x: -122.6, z: 66.8, yawDeg: 90 },
  { id: "tower", model: 0, x: -90.4, z: 66.6, yawDeg: -12 },
  { id: "seesaw", model: 1, x: -122.2, z: 84.6, yawDeg: 90 },
  { id: "sandbox", model: 0, x: -90.2, z: 84.8, yawDeg: 20 },
];

/** The utility cabinet by the south fence (Poly Haven `park-utility-box`). Its footprint is the model's, with a margin. */
export const PARK_UTILITY_BOX = { x: -114.8, z: 89.6, yawDeg: 0, margin: 0.1 } as const;

/** The painted timber of a crate or cabinet that stands in for a model that did not load. */
export const PARK_STAND_IN = { crate: "#8a5a34", cabinet: "#5f6770" } as const;
