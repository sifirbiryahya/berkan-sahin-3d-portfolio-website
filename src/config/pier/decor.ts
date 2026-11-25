import { PIER_HEAD } from "./layout";

/**
 * The pier's dressing (stage 12E): lamp posts along both edges, two benches facing south (towards
 * the sea and the camera; they can be sat on), mooring bollards on the head's south edge and a
 * lifebuoy on its north rail. World coordinates, metres, degrees (a bench's yaw 0 faces south).
 * On the low quality tier only the `essential` items are built (the deck, the benches and the
 * bollards always are: they are used).
 */

export interface PierLamp {
  id: string;
  x: number;
  z: number;
  essential: boolean;
}

/** Lamp posts on the rail line, about 8 m apart on each side, staggered. */
export const PIER_LAMPS: readonly PierLamp[] = [
  { id: "n-1", x: 32, z: 67.12, essential: true },
  { id: "n-2", x: 40, z: 67.12, essential: false },
  { id: "n-3", x: 48, z: 67.12, essential: true },
  { id: "n-4", x: 56, z: 67.12, essential: false },
  { id: "s-1", x: 36, z: 70.88, essential: false },
  { id: "s-2", x: 44, z: 70.88, essential: true },
  { id: "s-3", x: 52, z: 70.88, essential: false },
  { id: "s-4", x: 60, z: 70.88, essential: true },
];

/** A lamp post: its pole, the glowing head on it and the cap. Colours as sRGB hex. */
export const PIER_LAMP = {
  poleRadius: 0.06,
  poleHeight: 2.5,
  poleSegments: 6,
  head: { size: 0.28, height: 0.4 },
  cap: { radius: 0.26, height: 0.28, segments: 4 },
  poleColor: "#3a3f45",
  /** The baked lantern model (3.5 m tall) is scaled by this to stand as tall as the pole, head and cap. */
  modelScale: 0.92,
  /** A lamp post is a solid obstacle of this radius. */
  solidRadiusM: 0.15,
} as const;

export interface PierBench {
  id: string;
  x: number;
  z: number;
  yawDeg: number;
}

/** Two benches against the deck's north rail, facing south (a sitter looks out over the sea). */
export const PIER_BENCHES: readonly PierBench[] = [
  { id: "west", x: 36, z: 67.78, yawDeg: 0 },
  { id: "east", x: 44, z: 67.78, yawDeg: 0 },
];

/** Ids of the seats of the pier's benches start with this. */
export const PIER_BENCH_SEAT_PREFIX = "pier-bench:";

export function pierBenchSeatId(id: string): string {
  return `${PIER_BENCH_SEAT_PREFIX}${id}`;
}

/** Mooring bollards on the head's south edge, either side of the boat's berth. */
export const PIER_BOLLARDS = {
  xs: [61, 67],
  z: PIER_HEAD.maxZ - 0.35,
  radius: 0.16,
  height: 0.45,
  segments: 8,
  color: "#3a3f45",
  /** A bollard is a solid obstacle of this radius. */
  solidRadiusM: 0.25,
} as const;

/** The lifebuoy hung on the head's north rail: a ring of short bars, red and white. */
export const PIER_LIFEBUOY = {
  x: 64,
  z: PIER_HEAD.minZ + 0.3,
  centerHeight: 1.35,
  radius: 0.3,
  bars: 8,
  barSize: 0.1,
  /** A bar is this much longer than its share of the circle, so they meet. */
  barOverlap: 1.1,
  colors: ["#d9342b", "#f4f1ea"],
  essential: false,
} as const;

/** What a piece of cargo on the deck is (a model of the pier's set, stage 15E). */
export type PierCargoKind = "barrel" | "crate" | "chest";

export interface PierCargo {
  id: string;
  kind: PierCargoKind;
  x: number;
  z: number;
  yawDeg: number;
  scale: number;
}

/**
 * Barrels, crates and a chest on the deck: a pile at the landward end, one on the head's north-east
 * corner. They stand clear of the walk down the middle of the deck and of the boat's berth, and are
 * solid for walkers (`PIER_CARGO_SOLID_M`, by kind). Without the models `PIER_CARGO_FALLBACK` draws plain
 * stand-ins of the solid footprint.
 */
export const PIER_CARGO: readonly PierCargo[] = [
  { id: "w-barrel-1", kind: "barrel", x: 29.7, z: 67.75, yawDeg: 0, scale: 1 },
  { id: "w-barrel-2", kind: "barrel", x: 30.65, z: 67.6, yawDeg: 40, scale: 0.95 },
  { id: "w-crate", kind: "crate", x: 29.8, z: 70.3, yawDeg: 15, scale: 1 },
  { id: "m-chest", kind: "chest", x: 49.5, z: 70.35, yawDeg: 180, scale: 1 },
  { id: "h-barrel-1", kind: "barrel", x: 66.9, z: 66.1, yawDeg: 0, scale: 1 },
  { id: "h-crate-1", kind: "crate", x: 65.7, z: 66.0, yawDeg: 25, scale: 1 },
  { id: "h-crate-2", kind: "crate", x: 66.7, z: 67.2, yawDeg: -15, scale: 0.9 },
];

/** A piece of cargo is a solid obstacle of this radius, by kind (the larger half of the baked model's footprint). */
export const PIER_CARGO_SOLID_M: Readonly<Record<PierCargoKind, number>> = {
  barrel: 0.45,
  crate: 0.5,
  chest: 0.7,
};

/**
 * The plain stand-ins drawn when the cargo models are missing, so every cargo obstacle still has
 * something visible on the deck: a barrel is a cylinder of its solid radius, a crate and a chest a box of
 * its solid diameter. Heights in metres, sRGB hex colours, `segments` of the barrel's round.
 */
export const PIER_CARGO_FALLBACK = {
  segments: 12,
  barrel: { heightM: 0.8, color: "#7a5230" },
  crate: { heightM: 0.6, color: "#a9794a" },
  chest: { heightM: 1.2, color: "#6b4a2b" },
} as const;
