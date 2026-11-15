import { degToRad } from "@/lib/geometry";

import type { GroundBox } from "../districts/types";
import { BEACH, BOAT, BOATS, FOAM_SPOTS, PIER } from "../scenery";
import { COAST_X } from "../world";
import { PIER_DECK, PIER_HEAD } from "./layout";

/**
 * The motor boat and the sea it drives on (stage 12E, docs/adr/0020): its looks, where it is moored,
 * how it accelerates and turns (`BOAT_SIM`, the numbers of the simulation every vehicle of the
 * world shares; the bumper cars of stage 12G bring their own), the limits of the water and the solid
 * things in it, and the autopilot that drives it to a clicked point and back to the mooring. Metres,
 * seconds, radians unless a name says degrees; +x east (sea), +z south; yaw 0 = +z, towards +x
 * positive (the convention of the follower).
 */

/** Names of the boat's objects in the built scene. */
export const PIER_BOAT = {
  /** The id of the vehicle target (`{ kind: "vehicle", vehicleId }`). */
  id: "boat",
  /** The pivot the boat's mesh hangs on: the driver moves and tilts it. */
  pivot: "pier:boat",
  mesh: "pier:boat:mesh",
  /** Turkish name, said in the status and the "Aletler" menu. */
  label: "Tekne",
} as const;

/**
 * The boat's hull and fittings, bow towards +z (so yaw 0 heads south like every heading), the
 * origin on the waterline in the middle. The whole boat is one mesh on the plain `flat` material.
 */
export const MOTOR_BOAT = {
  /** Half the hull seen from above (`across` = x, `along` = z), from the bow to the stern corner; mirrored across x. */
  outline: [
    { across: 0, along: 2.1 },
    { across: 0.5, along: 1.6 },
    { across: 0.85, along: 0.4 },
    { across: 0.85, along: -1.7 },
    { across: 0.72, along: -2.1 },
  ],
  hull: {
    height: 0.6,
    draft: 0.25,
    /** Colours by height over the waterline: below it, the topsides and the stripe along the gunwale. */
    colors: { below: "#1d3a5c", sides: "#f4f1ea", stripe: "#d9342b" },
    /** The stripe along the top of the hull is this tall. */
    stripeHeightM: 0.1,
    deck: "#c9a878",
    /** The deck is the hull outline shrunk by this much, a hair above the gunwale line. */
    deckInset: 0.14,
    deckLift: 0.01,
  },
  /** The console forward: a block, its dashboard top, a tilted windscreen and a wheel. */
  console: {
    along: 0.65,
    size: { across: 0.7, height: 0.5, along: 0.5 },
    color: "#f4f1ea",
    top: "#2b3138",
    screen: {
      across: 0.8,
      height: 0.42,
      thickness: 0.04,
      tiltDeg: 28,
      color: "#9fd3e6",
    },
    /** The wheel and the dashboard's top share a thickness; the wheel lies this many of them over the top. */
    wheel: { size: 0.22, thickness: 0.04, lift: 1.5, color: "#2b3138" },
  },
  /** The driver's bench aft of the console: cushion and back. `topM` is the seat's top over the waterline. */
  seat: {
    along: -0.7,
    topM: 0.58,
    across: 1.05,
    depth: 0.45,
    backHeight: 0.4,
    backThickness: 0.1,
    cushion: "#c4452d",
    back: "#a8381f",
  },
  /** The outboard motor on the transom. */
  motor: {
    along: -2.25,
    size: { across: 0.3, height: 0.7, along: 0.32 },
    top: 0.82,
    color: "#2b3138",
    /** The cowl on top is this much wider than the leg. */
    cowl: { height: 0.24, growth: 1.15, color: "#d9342b" },
  },
  /** Where the rider's hips go: the seat in the pivot's frame, and the way the rider faces (degrees, 0 = the boat's +z). */
  rider: { offset: { x: 0, y: 0.58, z: -0.7 }, yawDeg: 0 },
  /** Click volume: an upright cylinder over the boat (it covers the bow and the stern of the 4.2 m hull). */
  click: { radiusM: 2, heightM: 1.2 },
  /** The test probe clicks this high over the water. */
  probeHeightM: 0.4,
} as const;

/** Where the boat is moored and where the character steps aboard. */
export const BOAT_DOCK = {
  /** On the head's south side, parallel to it, the bow to the east (towards the open sea). */
  x: PIER_HEAD.minX + 4,
  z: PIER_HEAD.maxZ + 1.6,
  yawDeg: 90,
  /** The character stands here on the head, an arm's length from the boat, before it steps aboard and after it steps off. */
  boarding: { x: PIER_HEAD.minX + 4, z: PIER_HEAD.maxZ - 1 },
  /** Facing the deck, west, when it steps off (degrees, 0 = +z, 90 = +x). */
  boardingYawDeg: -90,
  /** A boat this close to the mooring "İn" lands at once; farther, it first drives back. */
  dockRadiusM: 4.5,
  /** Counts as moored (the probe's `docked`) when this close and standing still. */
  mooredM: 0.4,
} as const;

/** How a driven boat pitches and rolls (none under reduced motion). */
export const BOAT_LEAN = {
  /** Bow up per m/s of speed, at most. */
  pitchPerMps: 0.012,
  maxPitch: 0.1,
  /** Heeling into a turn: per rad/s of yaw rate, at most. */
  rollPerRadS: 0.07,
  maxRoll: 0.14,
  /** The tilt follows its goal at this rate (per second). */
  smoothing: 6,
} as const;

/**
 * The simulation numbers of a vehicle: how it accelerates, brakes and turns, and how it bounces.
 * `fullTurnSpeedMps` over `maxTurnRateRadS` is the tightest turning circle (about 1.6 m); the turn
 * rate grows with speed up to it, so a boat at rest does not turn on the spot.
 */
export interface VehicleParams {
  maxSpeedMps: number;
  /** How much faster it goes with the boost held (Shift). */
  boostFactor: number;
  accelerationMps2: number;
  /** How fast it slows down with no throttle (water drag). */
  brakeMps2: number;
  maxTurnRateRadS: number;
  fullTurnSpeedMps: number;
  /** Share of the speed against a wall or rock that comes back (a soft bounce). */
  restitution: number;
  /** The circle the hull is treated as when it hits things. */
  radiusM: number;
  /**
   * With the throttle held it turns as if it went at least this fast, so a boat that a head-on bump
   * stopped against a wall (it keeps its heading) can swing away; with no throttle it does not turn.
   */
  minTurnSpeedMps: number;
  /** A bump turns the heading by at most this much (a head-on one does not turn it at all: the vehicle stops). */
  maxBumpTurnRad: number;
  /** A frame longer than this is simulated as this long (a tab that was asleep must not teleport the boat). */
  maxStepS: number;
}

export const BOAT_SIM: VehicleParams = {
  maxSpeedMps: 9,
  boostFactor: 1.5,
  accelerationMps2: 3.2,
  brakeMps2: 2.4,
  maxTurnRateRadS: 2.2,
  fullTurnSpeedMps: 3.6,
  restitution: 0.35,
  radiusM: 1.3,
  minTurnSpeedMps: 1.2,
  maxBumpTurnRad: degToRad(30),
  maxStepS: 0.1,
};

/** The autopilot: it drives to a clicked point (or back to the mooring) and stops there. */
export const AUTOPILOT = {
  /** Done when this close to the target (at least the tightest turning circle, so it can always get there). */
  arriveM: 1.8,
  /**
   * It aims at the speed it can still stop from over the rest of the way, braking at this share of
   * what the water's drag gives (below 1: it stops a little short rather than overshooting).
   */
  brakeShare: 0.7,
  minThrottle: 0.2,
  /** An intermediate waypoint counts as reached this close. */
  waypointReachM: 3.5,
  /** The route keeps this far off an obstacle's inflated outline. */
  detourMarginM: 1.5,
  /** The route has at most this many waypoints (the planner stops detouring after `maxDetours` levels). */
  maxWaypoints: 12,
  maxDetours: 3,
} as const;

/** The way back to the mooring ("İn" away from it). */
export const BOAT_RETURN = {
  /** Gives up and places the boat at the mooring after this long. */
  timeoutS: 25,
  /** Done when this close to the mooring (closer than `AUTOPILOT.arriveM`: the boat is then put in its place, so the jump is small). */
  arriveM: 0.6,
  /** It comes in from the west, level with the mooring, this far out: it ends up parallel to the pier. */
  approachM: 8,
} as const;

/** The sea the boat may drive on: west of it the beach, east of it the fog and the far mountains. */
export const SEA_AREA: GroundBox = {
  minX: COAST_X + 1.5,
  maxX: COAST_X + 215,
  minZ: -230,
  maxZ: 210,
};

export interface SeaCircle {
  x: number;
  z: number;
  radius: number;
}

export interface SeaRect extends GroundBox {
  id: string;
}

/** Share of a sailing ship's half length the boat treats as solid (the hull is narrow, the circle is not). */
const SAILBOAT_SOLID_SHARE = 0.8;

const SAILBOAT_HALF_LENGTH = Math.max(...BOAT.outline.map((point) => Math.abs(point.x)));

/** Rocks (the lighthouse's mole and rocks, the castle island and its boulders) and the three sailing ships. */
export const SEA_CIRCLES: readonly SeaCircle[] = [
  ...FOAM_SPOTS.map((spot) => ({ x: spot.x, z: spot.z, radius: spot.radius })),
  ...BOATS.map((boat) => ({
    x: boat.x,
    z: boat.z,
    radius: SAILBOAT_HALF_LENGTH * boat.scale * SAILBOAT_SOLID_SHARE,
  })),
];

/**
 * The shallows off the beach (the sand's slope under the water), the old short pier and the new pier
 * (its deck and head: the boat cannot pass between its piles).
 */
export const SEA_RECTS: readonly SeaRect[] = [
  {
    id: "beach",
    minX: COAST_X,
    maxX: COAST_X + BEACH.slope.runM,
    minZ: BEACH.startZ,
    maxZ: BEACH.endZ,
  },
  {
    id: "old-pier",
    minX: PIER.startX,
    maxX: PIER.endX,
    minZ: PIER.z - PIER.width / 2,
    maxZ: PIER.z + PIER.width / 2,
  },
  { id: "pier-deck", ...PIER_DECK },
  { id: "pier-head", ...PIER_HEAD },
];

/** The mooring's yaw in radians (the follower's convention). */
export const BOAT_DOCK_YAW = degToRad(BOAT_DOCK.yawDeg);

/**
 * The wake behind a boat (a ribbon of foam on the water): a ring buffer of the last `capacity`
 * points of its path, a new point every `spacingM`; each fades and widens as it ages. It shows only
 * while the boat goes faster than `minSpeedMps` (and while the last points fade out).
 */
const WAKE_SPACING_M = 0.7;
const WAKE_LIFE_S = 2.4;
/** The fixed points of the fastest (boosted) boat over a life, the live one at the stern and a spare. */
const WAKE_SPARE_POINTS = 2;

export const BOAT_WAKE = {
  capacity:
    Math.ceil((BOAT_SIM.maxSpeedMps * BOAT_SIM.boostFactor * WAKE_LIFE_S) / WAKE_SPACING_M) +
    WAKE_SPARE_POINTS,
  spacingM: WAKE_SPACING_M,
  lifeS: WAKE_LIFE_S,
  minSpeedMps: 1.2,
  /** Width of the ribbon at the stern and at the end of its life. */
  widthStartM: 0.7,
  widthEndM: 3.2,
  /** The foam's opacity at the stern. */
  alpha: 0.5,
  color: "#ffffff",
  /** The ribbon lies this far over the sea. */
  liftM: 0.04,
  /** The wake starts this far behind the boat's middle (at its stern). */
  sternOffsetM: 2,
} as const;
