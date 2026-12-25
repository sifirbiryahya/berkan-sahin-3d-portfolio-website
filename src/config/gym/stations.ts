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
} from "./fit";
import { GYM_PLATFORM } from "./layout";
import type { RepRange } from "./fit";
import {
  GYM_MODEL_FIT,
  LAT_BAR_PART,
  MACHINE_PARTS,
  gymMachine,
  machineFootprint,
} from "./machines";

/**
 * The gym's stations (stage 12D, docs/adr/0019; stage 16D made them data): the things the
 * character exercises on. Like a seat, a station is walked to (`approach`), taken on arrival (step
 * by step: `StationEntry`, `GYM_TRANSITION`) and left by standing up; unlike a seat, taking it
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
 * - `translate`: it moves by `offset` (the item's frame) from where it rests;
 * - `rotate`: it turns on its hinge (the pivot) about the item's x axis (positive: the top goes
 *   forwards) or its upright; let go it stands at `deg.rest`, ready to be taken;
 * - `spin`: it goes round with the cardio's cycle (the bike's cranks), about the item's x axis.
 */
export type PartMotion =
  | { kind: "hands"; hand: "both" | "left" | "right" }
  | { kind: "translate"; offset: { rest: Vec3; peak: Vec3 } }
  | { kind: "rotate"; axis: "x" | "y"; deg: RepRange }
  | { kind: "spin" };

export interface MovingPart {
  /** The name of its pivot in the built world (one mesh, or two for a barbell's plates and bar). */
  name: string;
  /** Where its pivot is when nobody uses it, in the item's frame (on its hooks, on the floor). */
  rest: Vec3;
  motion: PartMotion;
  /** The part of a baked machine that is drawn (else the builder makes it, by its name). */
  baked?: { machineId: string; part: string };
  /** It hangs on a cable from here (the item's frame): the cable follows it, longer and shorter. */
  cable?: { from: Vec3; radiusM: number; color: string };
}

/**
 * How the character gets onto a station and off it again (the way back): it walks to `stand`, turns
 * to face `facingDeg`, sits down where it stands (`sit`: the feet stay on the floor) and swings round
 * onto its place, or goes straight onto it (`step`); then it takes hold of the weight.
 */
export interface StationEntry {
  /** In the item's frame, on the floor (drawn metres). */
  stand: { x: number; z: number };
  /** Against the way the body faces on the station: 0 the same, 90 to its left. */
  facingDeg: number;
  /** Corners of the walk from the approach to `stand`, round the equipment. */
  via?: readonly { x: number; z: number }[];
  mount: "sit" | "step";
  /** The body goes over something on its way (a saddle): this high. */
  overM?: number;
  /**
   * Taking hold of the weight where it lies: the torso leans this far, and a standing body bends
   * its legs. Left out: the hands (or the feet) are on the thing as soon as the body is in place.
   */
  reach?: { torsoDeg: number; thighDeg?: number; shinDeg?: number };
  /** The weight is taken from its hooks with the shoulders: the body starts under it and steps out. */
  under?: boolean;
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
  entry: StationEntry;
  /** Click volume: an upright cylinder round the station. */
  click: { radiusM: number; heightM: number };
  /** One repetition (down and up) takes this long (a stride or a pedal turn for the cardio). */
  repPeriodS: number;
  /** The parts of the equipment that move with the exercise (none on the bar, the sit-up bench and the treadmill). */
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
/**
 * The moving parts (bars, levers, dumbbells: a mesh each) are not drawn from farther than this from the
 * gym's ground (metres): they are a few pixels there, and cost a dozen draw calls.
 */
export const GYM_PART_SEEN_WITHIN_M = 35;

/**
 * The low machines and the small gear (medium and high tiers: merged apart from the rest) are not
 * drawn from farther than this from the gym's ground, in metres: the fun fair sees little of them
 * behind its rides, and they were half of what its view cost (stage 20A). The floor, the rail, the
 * hall, the tall frames, the palms and the sign stay. Far enough that someone standing in the gym, the camera zoomed
 * all the way out, sees everything.
 */
export const GYM_FINE_SEEN_WITHIN_M = 46;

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
  /** The equal weights, drawn together (stage 20A): all six dumbbells, both barbells' plates and bars. */
  dumbbells: "gym:dumbbells",
  barbells: "gym:barbells",
  barbellBars: "gym:barbells:metal",
  ezBar: "gym:ez-bar",
  latBar: "gym:lat-bar",
  pecArmLeft: "gym:pec-arm-left",
  pecArmRight: "gym:pec-arm-right",
  rowLever: "gym:row-lever",
  pressSled: "gym:press-sled",
  extensionLever: "gym:extension-lever",
  curlLever: "gym:curl-lever",
  bikeCrank: "gym:bike-crank",
} as const;

/** The free-weight corner of the machine hall (its east end, behind the incline press). */
export const FREE_WEIGHTS = {
  lateralRaise: { at: { x: 15.6, z: 95.5 }, yawDeg: 0 } satisfies ParkItem,
  dumbbellCurl: { at: { x: 17.3, z: 95.5 }, yawDeg: 0 } satisfies ParkItem,
  ezCurl: { at: { x: 19, z: 95.5 }, yawDeg: 0 } satisfies ParkItem,
  /** Free dumbbells rest on the floor this far beside the feet, and in front (the press; the curl). */
  dumbbellSideM: 0.45,
  dumbbellFrontM: 0.5,
  dumbbellCurlFrontM: 0.15,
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

/** The side of a machine it is walked up to, by the item's frame: its +z, -z, +x or -x. */
type Side = "front" | "back" | "left" | "right";

/** Beside a machine's footprint, level with the middle of the footprint or with `level` along the side. */
function machineApproach(machineId: string, side: Side = "front", level?: number): Vec3 {
  const machine = gymMachine(machineId);
  const { width, depth, offsetX, offsetZ } = machineFootprint(machine);
  const out = (side === "front" || side === "back" ? depth : width) / 2 + APPROACH_M.machine;
  if (side === "front" || side === "back") {
    const z = offsetZ + (side === "front" ? out : -out);
    return itemPoint(machine.item, { x: level ?? offsetX, z });
  }
  const x = offsetX + (side === "left" ? out : -out);
  return itemPoint(machine.item, { x, z: level ?? offsetZ });
}

/** How far the feet stand in front of the hips' place before sitting down (drawn metres). */
const SIT_STEP_M = 0.48;
const TURNED_AWAY_DEG = 90;

/**
 * Sitting down on a seat: from in front of it with the back to it, or from beside it, facing away
 * from it, and then the legs are swung round onto the machine.
 */
function sitFrom(hips: Vec3, side: Side, stepM: number = SIT_STEP_M): StationEntry {
  if (side === "left" || side === "right") {
    const sign = side === "left" ? 1 : -1;
    return {
      stand: { x: hips.x + sign * stepM, z: hips.z },
      facingDeg: sign * TURNED_AWAY_DEG,
      mount: "sit",
    };
  }
  return { stand: { x: hips.x, z: hips.z + stepM }, facingDeg: 0, mount: "sit" };
}

/**
 * A seated machine's station data: the body on its seat, facing the item's +z; walked up to from
 * `from`, sat down on from `sit` (the seat's open side).
 */
function seatedOn(
  machineId: string,
  seat: { x: number; y: number; z: number },
  { from = "front", sit = "front", pitchDeg = 0, stepM = SIT_STEP_M }: SeatOptions = {},
): Pick<Station, "item" | "root" | "ground" | "approach" | "entry"> {
  const machine = gymMachine(machineId);
  const hips = seatedHips(machineId, seat);
  return {
    item: machine.item,
    root: { family: "seated", local: hips, pitchDeg },
    ground: floorPoint(machine.item, hips.x, hips.z),
    approach: machineApproach(
      machineId,
      from,
      from === "left" || from === "right" ? hips.z : undefined,
    ),
    entry: sitFrom(hips, sit, stepM),
  };
}

interface SeatOptions {
  from?: Side;
  sit?: Side;
  pitchDeg?: number;
  stepM?: number;
}

/** The body goes straight to its place and faces the way it exercises. */
function stepTo(x: number, z: number): StationEntry {
  return { stand: { x, z }, facingDeg: 0, mount: "step" };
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
/** The knees go under a pad, the tower is in front: sat down on from the side, walked up to from behind. */
const LAT = seatedOn("lat-pulldown", FIT.latPulldown.seat, { from: "back", sit: "left" });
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

/** How far the leg press's sled has gone when it is `slideM` up its rail (it rises at 45 degrees). */
function sledOffset(slideM: number): Vec3 {
  const along = slideM * Math.SQRT1_2;
  const from = machineLocal("leg-press", { x: 0, y: 0, z: 0 });
  const to = machineLocal("leg-press", { x: along, y: along, z: 0 });
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
}

/** A machine's lever on its hinge, about the user's own left-right axis. */
function lever(
  name: string,
  machineId: string,
  fit: { hinge: { x: number; y: number; z: number }; deg: RepRange },
): MovingPart {
  return {
    name,
    rest: machineLocal(machineId, fit.hinge),
    motion: { kind: "rotate", axis: "x", deg: fit.deg },
    baked: { machineId, part: MACHINE_PARTS.lever },
  };
}

/** One arm of the pec deck on its upright hinge: they swing in towards each other. */
function pecArm(side: "left" | "right"): MovingPart {
  const { hingeLeft, hingeRight, deg } = FIT.pecDeck;
  const left = side === "left";
  const sign = left ? -1 : 1;
  return {
    name: left ? GYM_NAMES.pecArmLeft : GYM_NAMES.pecArmRight,
    rest: machineLocal("pec-deck", left ? hingeLeft : hingeRight),
    motion: {
      kind: "rotate",
      axis: "y",
      deg: { rest: sign * deg.rest, peak: sign * deg.peak },
    },
    baked: {
      machineId: "pec-deck",
      part: left ? MACHINE_PARTS.pecArmLeft : MACHINE_PARTS.pecArmRight,
    },
  };
}

const BIKE_HIPS = seatedHips("air-bike", FIT.airBike.seat);
/** Beside the bike, and how high the body goes over its saddle. */
const BIKE_MOUNT = { sideM: 0.62, overM: 0.16 } as const;
const TREADMILL_DECK = machineLocal("treadmill", FIT.treadmill.deck);
/** Past the foot end of the bench press's pad, with the back to it. */
const BENCH_STAND_M = 0.16;

/** The shoulder press's hips on the adjustable bench (item frame). */
const PRESS_HIPS = seatedHips("adjustable-bench", FIT.adjustableBench.seat);
const PRESS_SEAT = seatedOn("adjustable-bench", FIT.adjustableBench.seat);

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

/** Down to the dumbbells on the floor: the legs bend, the back leans. */
const SQUAT_DOWN = { torsoDeg: 60, thighDeg: -95, shinDeg: 120 } as const;
/** The walk round the EZ bar's stand (drawn metres of its item). */
const EZ_WAY_ROUND = { x: 0.78, z: 1.2 } as const;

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
    entry: stepTo(0, 0),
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
    // Past the foot end of the pad: the thighs lie along it, the shins hang off it.
    entry: {
      stand: { x: 0, z: BENCH_PAD.to + BENCH_STAND_M },
      facingDeg: 0,
      mount: "sit",
      reach: { torsoDeg: 0 },
    },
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
    entry: sitFrom(situpHips(), "right"),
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
    entry: { ...stepTo(0, 0), under: true },
    click: { radiusM: 1.2, heightM: 2.4 },
    repPeriodS: REP_S.squat,
    moving: [
      {
        name: GYM_NAMES.squatBarbell,
        rest: machineLocal("squat-rack", FIT.squatRack.hooks),
        motion: { kind: "hands", hand: "both" },
      },
    ],
    startText: "Squat rafına geçildi.",
  },
  {
    id: "shoulder-press",
    kind: "shoulderPress",
    label: "Omuz press",
    ...PRESS_SEAT,
    entry: { ...PRESS_SEAT.entry, reach: { torsoDeg: 68 } },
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
    entry: { ...stepTo(0, 0), reach: SQUAT_DOWN },
    click: { radiusM: 0.9, heightM: 2.2 },
    repPeriodS: REP_S.raise,
    moving: freeDumbbells(
      { x: 0, y: 0, z: 0 },
      0,
      GYM_NAMES.raiseDumbbellLeft,
      GYM_NAMES.raiseDumbbellRight,
    ),
    startText: "Dambıllar alındı: yana açış.",
  },
  {
    id: "dumbbell-curl",
    kind: "dumbbellCurl",
    label: "Dambıl curl",
    ...standingAt(CURL),
    entry: { ...stepTo(0, 0), reach: SQUAT_DOWN },
    click: { radiusM: 0.9, heightM: 2.2 },
    repPeriodS: REP_S.curl,
    moving: freeDumbbells(
      { x: 0, y: 0, z: 0 },
      FREE_WEIGHTS.dumbbellCurlFrontM,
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
    // Round the bar's stand, which is in front.
    entry: {
      ...stepTo(0, 0),
      via: [
        { x: -EZ_WAY_ROUND.x, z: EZ_WAY_ROUND.z },
        { x: -EZ_WAY_ROUND.x, z: 0 },
      ],
      reach: { torsoDeg: 48, thighDeg: -45, shinDeg: 75 },
    },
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
    moving: [pecArm("left"), pecArm("right")],
    startText: "Pec deck makinesine oturuldu.",
  },
  {
    id: "lat-pulldown",
    kind: "latPulldown",
    label: "Lat pulldown",
    ...LAT,
    entry: { ...LAT.entry, reach: { torsoDeg: 0 } },
    click: { radiusM: 1.1, heightM: 2.6 },
    repPeriodS: REP_S.machine,
    moving: [
      {
        name: GYM_NAMES.latBar,
        rest: LAT_BAR_REST,
        motion: { kind: "translate", offset: { rest: latBarOffset(0), peak: latBarOffset(1) } },
        baked: { machineId: "lat-pulldown", part: LAT_BAR_PART },
        cable: {
          from: machineLocal("lat-pulldown", FIT.latPulldown.pulley),
          ...FIT.latPulldown.cable,
        },
      },
    ],
    startText: "Lat pulldown makinesine oturuldu.",
  },
  {
    id: "seated-row",
    kind: "seatedRow",
    label: "Oturarak çekiş",
    // The seat is high: the feet stay close to it.
    ...seatedOn("seated-row", FIT.seatedRow.seat, { from: "back", sit: "left", stepM: 0.36 }),
    click: { radiusM: 1.2, heightM: 2 },
    repPeriodS: REP_S.machine,
    moving: [lever(GYM_NAMES.rowLever, "seated-row", FIT.seatedRow)],
    startText: "Oturarak çekiş makinesine oturuldu.",
  },
  {
    id: "leg-press",
    kind: "legPress",
    label: "Leg press",
    // The sled hangs in front: sat down on from the side.
    ...seatedOn("leg-press", FIT.legPress.seat, {
      from: "left",
      sit: "left",
      pitchDeg: -FIT.legPress.reclineDeg,
    }),
    click: { radiusM: 1.4, heightM: 1.8 },
    repPeriodS: REP_S.legPress,
    moving: [
      {
        name: GYM_NAMES.pressSled,
        rest: machineLocal("leg-press", FIT.legPress.plate),
        motion: {
          kind: "translate",
          offset: {
            rest: sledOffset(FIT.legPress.slideM.rest),
            peak: sledOffset(FIT.legPress.slideM.peak),
          },
        },
        baked: { machineId: "leg-press", part: MACHINE_PARTS.sled },
      },
    ],
    startText: "Leg press makinesine oturuldu.",
  },
  {
    id: "leg-extension",
    kind: "legExtension",
    label: "Bacak uzatma",
    // The rollers and their arm come from the left: the right side is open.
    ...seatedOn("leg-extension", FIT.legExtension.seat, {
      from: "right",
      sit: "right",
      pitchDeg: -FIT.legExtension.reclineDeg,
    }),
    click: { radiusM: 1.1, heightM: 1.8 },
    repPeriodS: REP_S.legs,
    moving: [lever(GYM_NAMES.extensionLever, "leg-extension", FIT.legExtension)],
    startText: "Bacak uzatma makinesine oturuldu.",
  },
  {
    id: "leg-curl",
    kind: "legCurl",
    label: "Bacak bükme",
    // The weights stand on the right: the left side is open.
    ...seatedOn("leg-curl", FIT.legCurl.seat, {
      from: "left",
      sit: "left",
      pitchDeg: -FIT.legCurl.reclineDeg,
    }),
    click: { radiusM: 1.1, heightM: 1.8 },
    repPeriodS: REP_S.legs,
    moving: [lever(GYM_NAMES.curlLever, "leg-curl", FIT.legCurl)],
    startText: "Bacak bükme makinesine oturuldu.",
  },
  {
    id: "treadmill",
    kind: "treadmill",
    label: "Koşu bandı",
    item: gymMachine("treadmill").item,
    root: {
      family: "standing",
      local: TREADMILL_DECK,
      pitchDeg: 0,
    },
    ground: floorPoint(gymMachine("treadmill").item, TREADMILL_DECK.x, TREADMILL_DECK.z),
    // The console is in front: stepped onto from behind.
    approach: machineApproach("treadmill", "back"),
    entry: stepTo(TREADMILL_DECK.x, TREADMILL_DECK.z),
    click: { radiusM: 1.2, heightM: 2.2 },
    repPeriodS: CHARACTER.pose.postures.treadmill.cycleS,
    moving: [],
    startText: "Koşu bandına çıkıldı.",
  },
  {
    id: "bike",
    kind: "bike",
    label: "Kondisyon bisikleti",
    ...seatedOn("air-bike", FIT.airBike.seat, { from: "back" }),
    // From beside it, a leg over the saddle.
    entry: {
      ...stepTo(BIKE_HIPS.x + BIKE_MOUNT.sideM, BIKE_HIPS.z),
      overM: BIKE_MOUNT.overM,
    },
    click: { radiusM: 1.1, heightM: 2 },
    repPeriodS: CHARACTER.pose.postures.bike.cycleS,
    moving: [
      {
        name: GYM_NAMES.bikeCrank,
        rest: machineLocal("air-bike", FIT.airBike.axle),
        motion: { kind: "spin" },
        baked: { machineId: "air-bike", part: MACHINE_PARTS.crank },
      },
    ],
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

/**
 * Getting onto a station and off it (`StationEntry`), seconds: the walk from the approach at
 * `walkMps`, sitting down, swinging round onto the machine (or stepping onto the spot), taking hold
 * of the weight. Getting off plays the same backwards, `leaveRate` times as fast, after the
 * repetition under way has been let down to its start (`finishS` for a whole one).
 */
export const GYM_TRANSITION = {
  walkMps: 1.5,
  sitS: 0.75,
  settleS: 1.1,
  gripS: 1.05,
  leaveRate: 1.35,
  finishS: 0.9,
  /** The body turns to face away from the seat over the last part of its walk. */
  turnShareM: 0.55,
  /** Cardio starts slowly and stops slowly: seconds to its full pace and from it. */
  paceUpS: 2.2,
  paceDownS: 0.8,
  /** The step up onto the treadmill: over this much of the walk's end. */
  stepUpM: 0.9,
  /** The squat's step out from under the hooks: the legs swing this much (degrees). */
  stepOut: { thighDeg: 20, kneeDeg: 26 },
  /** The walk's last pose goes over into sitting down over this share of it. */
  sitBlendShare: 0.3,
  /** A thing taken where it lies closes the last centimetres to the hand over this share of taking it. */
  closeShare: 0.25,
  /** The elbows' way while the hands go to a weight that lies still: out and back. */
  reachElbow: { x: 0.7, y: -0.4, z: -0.6 },
} as const;
