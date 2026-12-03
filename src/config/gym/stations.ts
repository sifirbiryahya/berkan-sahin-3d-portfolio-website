import type { Vec3 } from "@/lib/geometry";

import { CHARACTER } from "../character";
import { itemPoint, type ParkItem } from "../park/equipment";
import { HEX_DUMBBELL, PULLUP, SITUP } from "./equipment";
import {
  BENCH_PAD,
  BENCH_PAD_TOP_M,
  PULLUP_BAR,
  latGripLocal,
  lyingHips,
  machineLocal,
  seatedHips,
  situpHips,
  type RepRange,
} from "./fit";
import { GYM_PLATFORM } from "./layout";
import { GYM_MODEL_FIT, gymMachine, machineFootprint } from "./machines";

/**
 * The gym's stations (stage 12D, docs/adr/0019; stage 16D made them data): the things the
 * character exercises on. Like a seat, a station is walked to (`approach`), taken on arrival (the
 * body settles onto it over `SEATING.sitDownS`) and left by standing up; unlike a seat, taking it
 * starts repetitions that go on until then. Each station says how the body is held (`root`) and
 * which parts of its equipment move (`moving`). Plain data; the body's place is in `fit.ts`, the
 * poses and the moving parts in `src/three/life/exercise`.
 */

/** The exercises, each with its own posture. */
export type StationKind =
  | "pullup"
  | "benchPress"
  | "situp"
  | "squat"
  | "shoulderPress"
  | "lateralRaise"
  | "dumbbellCurl"
  | "ezCurl"
  | "pecDeck"
  | "latPulldown"
  | "seatedRow"
  | "legPress"
  | "legExtension"
  | "legCurl"
  | "treadmill"
  | "bike";

/** How the body is held: hung from a bar, laid on its back, seated, or standing on its feet. */
export type StationFamily = "hanging" | "lying" | "seated" | "standing";

export interface StationRoot {
  family: StationFamily;
  /**
   * In the item's frame: the bar the hands hold (hanging), the hips joint (lying, seated) or the
   * root between the soles (standing).
   */
  local: Vec3;
  /** The body is pitched about its lateral axis by this much: upright 0, lying on its back -90. */
  pitchDeg: number;
}

/**
 * How a moving part goes with the exercise, `amount` (0..1) of the way through a repetition:
 * - `hands`: it is held, and follows the hands (`both`: their middle, a bar or a pair of dumbbells
 *   held across; or one hand);
 * - `rotate`: it turns about the item's `axis` through its pivot by `deg`;
 * - `translate`: it moves by `offset` (the item's frame) from where it rests.
 * Before the body has settled it moves from where it rests to its place at the start of a
 * repetition.
 */
export type PartMotion =
  | { kind: "hands"; hand: "both" | "left" | "right" }
  | { kind: "rotate"; axis: "x" | "y" | "z"; deg: RepRange }
  | { kind: "translate"; offset: { rest: Vec3; peak: Vec3 } };

export interface MovingPart {
  /** The name of its pivot in the built world (one mesh, or two for a barbell's plates and bar). */
  name: string;
  /** Where its pivot is when nobody uses it, in the item's frame (on its hooks, on the floor). */
  rest: Vec3;
  motion: PartMotion;
}

export interface Station {
  id: string;
  kind: StationKind;
  /** Turkish name, shown in the list and said by the status. */
  label: string;
  /** The equipment's frame: the body faces (or lies with its feet towards) the item's +z. */
  item: ParkItem;
  root: StationRoot;
  /** Where the body is on the ground (the middle of the equipment): the camera follows it. */
  ground: Vec3;
  /** Where the character walks to before it takes the station. */
  approach: Vec3;
  /** Click volume: an upright cylinder round the station. */
  click: { radiusM: number; heightM: number };
  /** One repetition (down and up) takes this long (a stride or a pedal turn for the cardio). */
  repPeriodS: number;
  /** The parts of the equipment that move with the exercise (none on most machines). */
  moving: readonly MovingPart[];
  /** What is said when the station is taken. */
  startText: string;
}

/**
 * How far in front of a station the character walks to (a pull-up bar), beside it (a bench) or in
 * front of a machine's footprint (`machine`: the body's half width, its skin and a grid cell, so
 * the spot is walkable). A character standing up from the bench press stands there too: 2.5 m
 * keeps it clear of the barbell's plates also as the camera sees it (visual QA).
 */
export const APPROACH_M = { pullup: 1.8, bench: 2.5, machine: 1, free: 1.8 } as const;

/** Names of the gym's group and of its moving parts in the built world. */
export const GYM_NAMES = {
  group: "gym",
  barbell: "gym:barbell",
  squatBarbell: "gym:squat-barbell",
  pressDumbbellLeft: "gym:press-dumbbell-left",
  pressDumbbellRight: "gym:press-dumbbell-right",
  raiseDumbbellLeft: "gym:raise-dumbbell-left",
  raiseDumbbellRight: "gym:raise-dumbbell-right",
  curlDumbbellLeft: "gym:curl-dumbbell-left",
  curlDumbbellRight: "gym:curl-dumbbell-right",
  ezBar: "gym:ez-bar",
  latBar: "gym:lat-bar",
} as const;

/** The free-weight corner of the machine hall (its east end, behind the incline press). */
export const FREE_WEIGHTS = {
  lateralRaise: { at: { x: 15.6, z: 95.5 }, yawDeg: 0 } satisfies ParkItem,
  dumbbellCurl: { at: { x: 17.3, z: 95.5 }, yawDeg: 0 } satisfies ParkItem,
  ezCurl: { at: { x: 19, z: 95.5 }, yawDeg: 0 } satisfies ParkItem,
  /** Free dumbbells rest on the floor this far beside the feet (lateral raise) or in front (curls). */
  dumbbellSideM: 0.45,
  dumbbellFrontM: 0.5,
  /** The EZ bar's stand: in front of the body, its hooks this high (drawn metres). */
  ezStand: { frontM: 0.62, hookY: 0.78 },
  /** The navigation footprint of a free-weight spot (the dumbbells or the stand). */
  solid: { width: 1.2, depth: 0.5, standDepth: 0.4 },
} as const;

/** The free dumbbells' heads lie on the floor: their middle is this high (half the heaviest head). */
const DUMBBELL_REST_Y = HEX_DUMBBELL.head.sizeTo / 2 + GYM_PLATFORM.lift;

/** Rep periods, seconds (the cardio's are a stride and a pedal turn, the posture's own cycle). */
const REP_S = {
  pullup: 2.2,
  bench: 2.4,
  situp: 2,
  squat: 2.6,
  press: 2.4,
  raise: 2.2,
  curl: 2,
  ez: 2.2,
  machine: 2.4,
  legPress: 2.6,
  legs: 2.2,
} as const;

/** Where the pad of a bench is centred along its item's z. */
const padMiddleZ = (pad: { from: number; to: number }): number => (pad.from + pad.to) / 2;

/** A point of the item's frame, on the floor. */
const floorPoint = (item: ParkItem, x: number, z: number): Vec3 => itemPoint(item, { x, z });

/**
 * Where the character walks to before a station, as a point of the item's own frame turned into
 * the world (`itemPoint`), so a station placed at any yaw has its approach on its own side: in
 * front of a bar (its +z), beside a bench (its -x side, level with the pad's middle `padMiddleZ`).
 */
export function stationApproach(kind: "pullup" | "bench", item: ParkItem, padMiddleZ = 0): Vec3 {
  if (kind === "pullup") return itemPoint(item, { x: 0, z: padMiddleZ + APPROACH_M.pullup });
  return itemPoint(item, { x: -APPROACH_M.bench, z: padMiddleZ });
}

/** In front of a machine's footprint (the item's +z), where the body faces. */
function machineApproach(machineId: string): Vec3 {
  const machine = gymMachine(machineId);
  const footprint = machineFootprint(machine);
  return itemPoint(machine.item, {
    x: footprint.offsetX,
    z: footprint.offsetZ + footprint.depth / 2 + APPROACH_M.machine,
  });
}

/** A seated machine's station data: the body on its seat, facing the item's +z. */
function seatedOn(
  machineId: string,
  seat: { x: number; y: number; z: number },
  pitchDeg = 0,
): Pick<Station, "item" | "root" | "ground" | "approach"> {
  const machine = gymMachine(machineId);
  const hips = seatedHips(machineId, seat);
  return {
    item: machine.item,
    root: { family: "seated", local: hips, pitchDeg },
    ground: floorPoint(machine.item, hips.x, hips.z),
    approach: machineApproach(machineId),
  };
}

/** A standing station in the free-weight corner: the body at the item's origin. */
function standingAt(item: ParkItem): Pick<Station, "item" | "root" | "ground" | "approach"> {
  return {
    item,
    root: { family: "standing", local: { x: 0, y: GYM_PLATFORM.lift, z: 0 }, pitchDeg: 0 },
    ground: floorPoint(item, 0, 0),
    approach: floorPoint(item, 0, APPROACH_M.free),
  };
}

const FIT = GYM_MODEL_FIT;
const BENCH = gymMachine("bench-press");
const SQUAT = gymMachine("squat-rack");
const BENCH_HIPS = lyingHips(BENCH_PAD_TOP_M);
const LAT = seatedOn("lat-pulldown", FIT.latPulldown.seat);
const LAT_BAR_REST = machineLocal("lat-pulldown", FIT.latPulldown.bar);
/** The lat pulldown's bar moves to the hands: from where it rests to them, `amount` of the way. */
function latBarOffset(amount: number): Vec3 {
  const hands = latGripLocal(LAT.root.local, amount);
  return {
    x: hands.x - LAT_BAR_REST.x,
    y: hands.y - LAT_BAR_REST.y,
    z: hands.z - LAT_BAR_REST.z,
  };
}

/** The shoulder press's hips on the adjustable bench (item frame). */
const PRESS_HIPS = seatedHips("adjustable-bench", FIT.adjustableBench.seat);

/**
 * A dumbbell for each hand, resting on the floor beside the body's line (`dumbbellSideM` out from
 * `from`, `frontM` in front of it): each follows its own hand (the hands do not keep their
 * distance through a press or a curl).
 */
function freeDumbbells(from: Vec3, frontM: number, left: string, right: string): MovingPart[] {
  return [
    { name: left, hand: "left" as const, side: 1 },
    { name: right, hand: "right" as const, side: -1 },
  ].map(({ name, hand, side }) => ({
    name,
    rest: { x: from.x + side * FREE_WEIGHTS.dumbbellSideM, y: DUMBBELL_REST_Y, z: from.z + frontM },
    motion: { kind: "hands", hand },
  }));
}

const RAISE = FREE_WEIGHTS.lateralRaise;
const CURL = FREE_WEIGHTS.dumbbellCurl;
const EZ = FREE_WEIGHTS.ezCurl;

export const GYM_STATIONS: readonly Station[] = [
  {
    id: "pull-up",
    kind: "pullup",
    label: "Barfiks",
    item: PULLUP.item,
    root: { family: "hanging", local: { x: 0, y: PULLUP_BAR.y, z: PULLUP_BAR.z }, pitchDeg: 0 },
    ground: floorPoint(PULLUP.item, 0, 0),
    approach: stationApproach("pullup", PULLUP.item),
    click: { radiusM: 1.3, heightM: 3.3 },
    repPeriodS: REP_S.pullup,
    moving: [],
    startText: "Barfikse asılındı.",
  },
  {
    id: "bench-press",
    kind: "benchPress",
    label: "Bench press",
    item: BENCH.item,
    root: { family: "lying", local: BENCH_HIPS, pitchDeg: -90 },
    ground: floorPoint(BENCH.item, 0, padMiddleZ(BENCH_PAD)),
    approach: stationApproach("bench", BENCH.item, padMiddleZ(BENCH_PAD)),
    click: { radiusM: 1.25, heightM: 1.6 },
    repPeriodS: REP_S.bench,
    moving: [
      {
        name: GYM_NAMES.barbell,
        rest: machineLocal("bench-press", FIT.weightBench.hooks),
        motion: { kind: "hands", hand: "both" },
      },
    ],
    startText: "Bench press sehpasına yatıldı.",
  },
  {
    id: "sit-up",
    kind: "situp",
    label: "Mekik",
    item: SITUP.item,
    root: { family: "lying", local: situpHips(), pitchDeg: -(90 + SITUP.declineDeg) },
    ground: floorPoint(SITUP.item, 0, padMiddleZ(SITUP.pad)),
    approach: stationApproach("bench", SITUP.item, padMiddleZ(SITUP.pad)),
    click: { radiusM: 1.2, heightM: 1.3 },
    repPeriodS: REP_S.situp,
    moving: [],
    startText: "Mekik sehpasına yatıldı.",
  },
  {
    id: "squat",
    kind: "squat",
    label: "Squat",
    item: SQUAT.item,
    root: { family: "standing", local: { x: 0, y: GYM_PLATFORM.lift, z: 0 }, pitchDeg: 0 },
    ground: floorPoint(SQUAT.item, 0, 0),
    approach: machineApproach("squat-rack"),
    click: { radiusM: 1.2, heightM: 2.4 },
    repPeriodS: REP_S.squat,
    moving: [
      {
        name: GYM_NAMES.squatBarbell,
        rest: machineLocal("squat-rack", FIT.squatRack.hooks),
        motion: { kind: "hands", hand: "both" },
      },
    ],
    startText: "Squat sehpasına geçildi.",
  },
  {
    id: "shoulder-press",
    kind: "shoulderPress",
    label: "Omuz press",
    ...seatedOn("adjustable-bench", FIT.adjustableBench.seat),
    click: { radiusM: 1, heightM: 2.2 },
    repPeriodS: REP_S.press,
    moving: freeDumbbells(
      PRESS_HIPS,
      FREE_WEIGHTS.dumbbellFrontM,
      GYM_NAMES.pressDumbbellLeft,
      GYM_NAMES.pressDumbbellRight,
    ),
    startText: "Omuz press için sehpaya oturuldu.",
  },
  {
    id: "lateral-raise",
    kind: "lateralRaise",
    label: "Yana açış",
    ...standingAt(RAISE),
    click: { radiusM: 0.9, heightM: 2.2 },
    repPeriodS: REP_S.raise,
    moving: [
      {
        name: GYM_NAMES.raiseDumbbellLeft,
        rest: { x: FREE_WEIGHTS.dumbbellSideM, y: DUMBBELL_REST_Y, z: 0 },
        motion: { kind: "hands", hand: "left" },
      },
      {
        name: GYM_NAMES.raiseDumbbellRight,
        rest: { x: -FREE_WEIGHTS.dumbbellSideM, y: DUMBBELL_REST_Y, z: 0 },
        motion: { kind: "hands", hand: "right" },
      },
    ],
    startText: "Dambıllar alındı: yana açış.",
  },
  {
    id: "dumbbell-curl",
    kind: "dumbbellCurl",
    label: "Dambıl curl",
    ...standingAt(CURL),
    click: { radiusM: 0.9, heightM: 2.2 },
    repPeriodS: REP_S.curl,
    moving: freeDumbbells(
      { x: 0, y: 0, z: 0 },
      FREE_WEIGHTS.dumbbellFrontM,
      GYM_NAMES.curlDumbbellLeft,
      GYM_NAMES.curlDumbbellRight,
    ),
    startText: "Dambıllar alındı: curl.",
  },
  {
    id: "ez-curl",
    kind: "ezCurl",
    label: "EZ bar curl",
    ...standingAt(EZ),
    click: { radiusM: 0.9, heightM: 2.2 },
    repPeriodS: REP_S.ez,
    moving: [
      {
        name: GYM_NAMES.ezBar,
        rest: {
          x: 0,
          y: FREE_WEIGHTS.ezStand.hookY + GYM_PLATFORM.lift,
          z: FREE_WEIGHTS.ezStand.frontM,
        },
        motion: { kind: "hands", hand: "both" },
      },
    ],
    startText: "EZ bar alındı.",
  },
  {
    id: "pec-deck",
    kind: "pecDeck",
    label: "Pec deck",
    ...seatedOn("pec-deck", FIT.pecDeck.seat),
    click: { radiusM: 1.1, heightM: 2.2 },
    repPeriodS: REP_S.machine,
    moving: [],
    startText: "Pec deck makinesine oturuldu.",
  },
  {
    id: "lat-pulldown",
    kind: "latPulldown",
    label: "Lat pulldown",
    ...LAT,
    click: { radiusM: 1.1, heightM: 2.6 },
    repPeriodS: REP_S.machine,
    moving: [
      {
        name: GYM_NAMES.latBar,
        rest: LAT_BAR_REST,
        motion: { kind: "translate", offset: { rest: latBarOffset(0), peak: latBarOffset(1) } },
      },
    ],
    startText: "Lat pulldown makinesine oturuldu.",
  },
  {
    id: "seated-row",
    kind: "seatedRow",
    label: "Oturarak çekiş",
    ...seatedOn("seated-row", FIT.seatedRow.seat),
    click: { radiusM: 1.2, heightM: 2 },
    repPeriodS: REP_S.machine,
    moving: [],
    startText: "Kürek çekiş makinesine oturuldu.",
  },
  {
    id: "leg-press",
    kind: "legPress",
    label: "Leg press",
    ...seatedOn("leg-press", FIT.legPress.seat, -FIT.legPress.reclineDeg),
    click: { radiusM: 1.4, heightM: 1.8 },
    repPeriodS: REP_S.legPress,
    moving: [],
    startText: "Leg press makinesine oturuldu.",
  },
  {
    id: "leg-extension",
    kind: "legExtension",
    label: "Bacak uzatma",
    ...seatedOn("leg-extension", FIT.legExtension.seat),
    click: { radiusM: 1.1, heightM: 1.8 },
    repPeriodS: REP_S.legs,
    moving: [],
    startText: "Bacak uzatma makinesine oturuldu.",
  },
  {
    id: "leg-curl",
    kind: "legCurl",
    label: "Bacak bükme",
    ...seatedOn("leg-curl", FIT.legCurl.seat),
    click: { radiusM: 1.1, heightM: 1.8 },
    repPeriodS: REP_S.legs,
    moving: [],
    startText: "Bacak bükme makinesine oturuldu.",
  },
  {
    id: "treadmill",
    kind: "treadmill",
    label: "Koşu bandı",
    item: gymMachine("treadmill").item,
    root: {
      family: "standing",
      local: machineLocal("treadmill", FIT.treadmill.deck),
      pitchDeg: 0,
    },
    ground: ((): Vec3 => {
      const deck = machineLocal("treadmill", FIT.treadmill.deck);
      return floorPoint(gymMachine("treadmill").item, deck.x, deck.z);
    })(),
    approach: machineApproach("treadmill"),
    click: { radiusM: 1.2, heightM: 2.2 },
    repPeriodS: CHARACTER.pose.postures.treadmill.cycleS,
    moving: [],
    startText: "Koşu bandına çıkıldı.",
  },
  {
    id: "bike",
    kind: "bike",
    label: "Kondisyon bisikleti",
    ...seatedOn("air-bike", FIT.airBike.seat),
    click: { radiusM: 1.1, heightM: 2 },
    repPeriodS: CHARACTER.pose.postures.bike.cycleS,
    moving: [],
    startText: "Bisiklete binildi.",
  },
];

/** The ids of the stations (the usables and the tests name them). */
export const STATION_IDS = {
  pullup: "pull-up",
  benchPress: "bench-press",
  situp: "sit-up",
  squat: "squat",
  shoulderPress: "shoulder-press",
  lateralRaise: "lateral-raise",
  dumbbellCurl: "dumbbell-curl",
  ezCurl: "ez-curl",
  pecDeck: "pec-deck",
  latPulldown: "lat-pulldown",
  seatedRow: "seated-row",
  legPress: "leg-press",
  legExtension: "leg-extension",
  legCurl: "leg-curl",
  treadmill: "treadmill",
  bike: "bike",
} as const satisfies Record<StationKind, string>;

export function stationById(id: string): Station | null {
  return GYM_STATIONS.find((station) => station.id === id) ?? null;
}

/** The repetition's clock: the shared shape of the curve (a short hold at each end). */
export const REP_CURVE = {
  /** Share of the period held still at each end (the bottom and the top). */
  holdShare: 0.08,
} as const;

/**
 * Idle motion of the gym: a moving part that was let go settles back to where it rests at this
 * rate (smoothing per second; at once under reduced motion).
 */
export const GYM_MOTION = {
  parts: { settlePerS: 6 },
} as const;
