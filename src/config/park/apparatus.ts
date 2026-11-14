import type { Apparatus, ApparatusRouteSpec } from "../apparatus";
import { CHARACTER } from "../character";
import { MONKEY_BARS, MONKEY_BARS_RUNG_Y, SLIDE, SLIDE_CHUTE_RUN, itemPoint } from "./equipment";
import { gripHeightM } from "./fit";

/**
 * The apparatus the character can use in the park (stage 12C, docs/adr/0019): the slide (up the
 * ladder, across the platform, down the chute) and the monkey bars (up the step, hand over hand
 * along the rungs, drop at the far end). Each route is a list of keyframes in the item's own
 * frame, turned to world coordinates here. The two swings and the seesaw are seats, not routes.
 */

const HANG = CHARACTER.pose.postures.hang;

/** How far above the ground the feet hang from the bars (the hands hold the rungs). */
export const HANG_FEET_HEIGHT_M =
  MONKEY_BARS_RUNG_Y - gripHeightM(HANG.upperArmDeg, HANG.forearmDeg);

/** Speeds along the routes (m/s). */
const SPEED = {
  walk: 1.6,
  ladder: 1.1,
  platform: 1.3,
  /** Seating at the top of the chute, then the slide itself speeds up. */
  seat: 1,
  chuteStart: 0.6,
  chuteEnd: 5.5,
  runOut: 3,
  runOutEnd: 1,
  stepUp: 0.9,
  grab: 0.8,
  hand: 1,
  drop: 1.8,
} as const;

/** Where a route ends beyond the foot of the slide / the last rung (metres). */
const RUN_OUT_M = 1;
const DROP_BEYOND_M = 0.9;
/** The first and last rung the hands hold, in from the rails' ends. */
const END_RUNG_INSET_M = 0.3;
/** How far before the ladder / the step the character starts its route (metres). */
const SLIDE_APPROACH_M = 1.3;
const BARS_APPROACH_M = 0.9;
/** The foot of the step: the character stands this far in from its front edge before it climbs. */
const STEP_FOOT_INSET_M = 0.1;
/** The upper tier of the step is the east half: the character stands in the middle of it (a share of the step's length). */
const STEP_TOP_SHARE = 0.75;

const slideAt = (z: number, y = 0) => itemPoint(SLIDE.item, { x: 0, y, z });
const barsAt = (x: number, y = 0) => itemPoint(MONKEY_BARS.item, { x, y, z: 0 });

const half = SLIDE.platform.size / 2;
const top = SLIDE.platform.height;
const ladderFootZ = -(half + SLIDE.ladder.run);
const chuteFootZ = half + SLIDE_CHUTE_RUN;

const SLIDE_ROUTE: ApparatusRouteSpec = {
  start: slideAt(ladderFootZ - SLIDE_APPROACH_M),
  steps: [
    { to: slideAt(ladderFootZ), posture: "stand", speedMps: SPEED.walk },
    { to: slideAt(-half, top), posture: "climb", speedMps: SPEED.ladder },
    { to: slideAt(0, top), posture: "stand", speedMps: SPEED.platform },
    { to: slideAt(half, top), posture: "stand", speedMps: SPEED.seat },
    {
      to: slideAt(chuteFootZ),
      posture: "slide",
      speedMps: SPEED.chuteStart,
      endSpeedMps: SPEED.chuteEnd,
      followSlope: true,
    },
    {
      to: slideAt(chuteFootZ + RUN_OUT_M),
      posture: "stand",
      speedMps: SPEED.runOut,
      endSpeedMps: SPEED.runOutEnd,
    },
  ],
  exitYawDeg: SLIDE.item.yawDeg,
};

const stepFrontX = -(MONKEY_BARS.length / 2 + MONKEY_BARS.step.gap + MONKEY_BARS.step.length);
const stepTopX = stepFrontX + MONKEY_BARS.step.length * STEP_TOP_SHARE;
const barsApproachX = stepFrontX - BARS_APPROACH_M;
const firstRungX = -MONKEY_BARS.length / 2 + END_RUNG_INSET_M;
const lastRungX = MONKEY_BARS.length / 2 - END_RUNG_INSET_M;

const BARS_ROUTE: ApparatusRouteSpec = {
  start: barsAt(barsApproachX),
  steps: [
    { to: barsAt(stepFrontX + STEP_FOOT_INSET_M), posture: "stand", speedMps: SPEED.walk },
    { to: barsAt(stepTopX, MONKEY_BARS.step.height), posture: "climb", speedMps: SPEED.stepUp },
    { to: barsAt(firstRungX, HANG_FEET_HEIGHT_M), posture: "hang", speedMps: SPEED.grab },
    { to: barsAt(lastRungX, HANG_FEET_HEIGHT_M), posture: "hang", speedMps: SPEED.hand },
    {
      to: barsAt(MONKEY_BARS.length / 2 + DROP_BEYOND_M),
      posture: "stand",
      speedMps: SPEED.drop,
    },
  ],
  exitYawDeg: MONKEY_BARS.item.yawDeg + 90,
};

export const PARK_APPARATUS: readonly Apparatus[] = [
  {
    id: "slide",
    label: "Kaydırak",
    approach: slideAt(ladderFootZ - SLIDE_APPROACH_M),
    click: {
      center: slideAt((chuteFootZ + ladderFootZ) / 2),
      radiusM: 1.7,
      heightM: SLIDE.platform.height + 1,
    },
    route: SLIDE_ROUTE,
    text: { started: "Kaydırağa çıkılıyor.", done: "Kaydıraktan kayıldı." },
  },
  {
    id: "monkey-bars",
    label: "Monkey bar",
    approach: barsAt(barsApproachX),
    click: {
      center: barsAt(0),
      radiusM: MONKEY_BARS.length / 2 + 0.8,
      heightM: MONKEY_BARS.heightM + 0.4,
    },
    route: BARS_ROUTE,
    text: { started: "Monkey bara asılınıyor.", done: "Monkey bardan geçildi." },
  },
];
