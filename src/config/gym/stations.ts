import type { Vec3 } from "@/lib/geometry";

import { itemPoint, type ParkItem } from "../park/equipment";
import { BENCH_PRESS, PULLUP, SITUP } from "./equipment";

/**
 * The gym's stations (stage 12D, docs/adr/0019): the three things the character exercises on. Like a
 * seat, a station is walked to (`approach`), taken on arrival (the body settles onto it over
 * `SEATING.sitDownS`) and left by standing up; unlike a seat, taking it starts repetitions that go
 * on until then. Plain data; the body's place and the poses are in `fit.ts` and `src/three/life/
 * exercise`.
 */

/** The three exercises, each with its own posture and its own body placement. */
export type StationKind = "pullup" | "benchPress" | "situp";

export interface Station {
  id: string;
  kind: StationKind;
  /** Turkish name, shown in the list and said by the status. */
  label: string;
  /** The equipment's frame: the body is placed in it (its yaw is the way the body faces or lies). */
  item: ParkItem;
  /** Where the body is on the ground (the middle of the equipment): the camera follows it. */
  ground: Vec3;
  /** Where the character walks to before it takes the station. */
  approach: Vec3;
  /** Click volume: an upright cylinder round the station. */
  click: { radiusM: number; heightM: number };
  /** One repetition (down and up) takes this long. */
  repPeriodS: number;
  /** The name of the moving object the exercise carries (the barbell), or null. */
  pivotName: string | null;
  /** What is said when the station is taken. */
  startText: string;
}

/**
 * How far in front of a station the character walks to (a pull-up bar) or beside it (a bench). A
 * character standing up from the bench press stands there too: 2.5 m keeps it clear of the
 * barbell's plates (1.1 m out from the bench) also as the camera sees it (visual QA).
 */
export const APPROACH_M = { pullup: 1.8, bench: 2.5 } as const;

/**
 * Where the character walks to before a station of `kind`, as a point of the item's own frame turned
 * into the world (`itemPoint`), so a station placed at any yaw has its approach on its own side.
 * `padMiddleZ` is where the pad is centred along the item's z (0 for the bar). In front of the
 * bar is its +z; a bench is walked to from its -x side (which is the world's +z side of the gym's
 * benches, turned 90 degrees along the platform).
 */
export function stationApproach(kind: StationKind, item: ParkItem, padMiddleZ = 0): Vec3 {
  if (kind === "pullup") return itemPoint(item, { x: 0, z: padMiddleZ + APPROACH_M.pullup });
  return itemPoint(item, { x: -APPROACH_M.bench, z: padMiddleZ });
}

/** Names of the moving parts of the gym in the built world. */
export const GYM_NAMES = {
  group: "gym",
  barbell: "gym:barbell",
} as const;

/** Where the pad of a bench is centred along its item's z. */
const padMiddleZ = (pad: { from: number; to: number }): number => (pad.from + pad.to) / 2;

function lyingGround(item: ParkItem, pad: { from: number; to: number }): Vec3 {
  return itemPoint(item, { x: 0, z: padMiddleZ(pad) });
}

const PULLUP_GROUND = itemPoint(PULLUP.item, { x: 0, z: 0 });
const BENCH_GROUND = lyingGround(BENCH_PRESS.item, BENCH_PRESS.pad);
const SITUP_GROUND = lyingGround(SITUP.item, SITUP.pad);

export const GYM_STATIONS: readonly Station[] = [
  {
    id: "pull-up",
    kind: "pullup",
    label: "Barfiks",
    item: PULLUP.item,
    ground: PULLUP_GROUND,
    approach: stationApproach("pullup", PULLUP.item),
    click: { radiusM: 1.3, heightM: 3.3 },
    repPeriodS: 2.2,
    pivotName: null,
    startText: "Barfikse asılındı.",
  },
  {
    id: "bench-press",
    kind: "benchPress",
    label: "Bench press",
    item: BENCH_PRESS.item,
    ground: BENCH_GROUND,
    approach: stationApproach("benchPress", BENCH_PRESS.item, padMiddleZ(BENCH_PRESS.pad)),
    click: { radiusM: 1.25, heightM: 1.6 },
    repPeriodS: 2.4,
    pivotName: GYM_NAMES.barbell,
    startText: "Bench press sehpasına yatıldı.",
  },
  {
    id: "sit-up",
    kind: "situp",
    label: "Mekik",
    item: SITUP.item,
    ground: SITUP_GROUND,
    approach: stationApproach("situp", SITUP.item, padMiddleZ(SITUP.pad)),
    click: { radiusM: 1.2, heightM: 1.3 },
    repPeriodS: 2,
    pivotName: null,
    startText: "Mekik sehpasına yatıldı.",
  },
];

/** The ids of the stations (the usables and the tests name them). */
export const STATION_IDS = {
  pullup: "pull-up",
  benchPress: "bench-press",
  situp: "sit-up",
} as const;

export function stationById(id: string): Station | null {
  return GYM_STATIONS.find((station) => station.id === id) ?? null;
}

/** The repetition's clock: the shared shape of the curve (a short hold at each end). */
export const REP_CURVE = {
  /** Share of the period held still at each end (the bottom and the top). */
  holdShare: 0.08,
} as const;

/**
 * Idle motion of the gym: an empty barbell that was let go settles back onto its rack at this
 * rate (smoothing per second; at once under reduced motion).
 */
export const GYM_MOTION = {
  barbell: { settlePerS: 6 },
} as const;
