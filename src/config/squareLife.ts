import { degToRad, type Vec3 } from "@/lib/geometry";

import { ADVENTURER_JOINTS } from "./adventurer";
import { GARDEN_BENCHES, gardenBenchSeatId } from "./garden";
import { GYM_BENCHES, gymBenchSeatId } from "./gym";
import {
  PARK_BENCHES,
  PARK_NAMES,
  SEESAW,
  SEESAW_REST_TILT,
  SWING_SET,
  itemPoint,
  parkBenchSeatId,
  swingSeatOffsets,
} from "./park";
import { LUNAPARK_BENCHES, lunaparkBenchSeatId, type GameId, type RideId } from "./lunapark";
import { PIER_BENCHES, pierBenchSeatId } from "./pier";
import { BENCHES, CLUTTER } from "./props";
import type { VehicleId } from "./vehicleTypes";

/**
 * The small pleasures of the square, the park and the gym (stages 11, 12C and 12D): sitting on a
 * bench, riding a swing or a seesaw, using a slide or the monkey bars, exercising on a station of
 * the gym (a pull-up bar, a bench press, a sit-up bench), petting a cat or a dog. A click on one of
 * them walks the character there (an ordinary walk); on arrival the character sits, swings,
 * crouches and pets, runs through the apparatus' route or takes the station and repeats its
 * exercise until it stands up. Any new click ends it. Plain data.
 */

/** What a click on the square can aim at besides a house and the ground. */
export type SquareTarget =
  | { kind: "seat"; seatId: string }
  | { kind: "apparatus"; apparatusId: string }
  | { kind: "station"; stationId: string }
  /** A vehicle to board and drive (the motor boat, stage 12E; the bumper car, stage 18). */
  | { kind: "vehicle"; vehicleId: VehicleId }
  /** A game to play (the balloon stall, stage 18). */
  | { kind: "game"; gameId: GameId }
  /** A ride of the fun fair to board (stage 12F): the ferris wheel, the carousel, the swinging ship. */
  | { kind: "ride"; rideId: RideId }
  | { kind: "animal"; animalId: string };

/** The kinds of seat: a bench, a swing, a seesaw. */
export type SeatKind = "bench" | "swing" | "seesaw";

/** Ids of the swing seats start with this (the benches' with "bench:", the seesaw's with "seesaw:"). */
export const SWING_SEAT_PREFIX = "swing:";
export const SEESAW_SEAT_PREFIX = "seesaw:";

/** A seat that moves: it hangs on or rides a named pivot object of the built world. */
export interface SeatRide {
  /** The name of the pivot object in the world. */
  pivotName: string;
  /** Where the top of the seat is, in the pivot's own frame. */
  offset: Vec3;
  /** How the sitter turns in the pivot's frame (degrees, 0 = the pivot's +z). */
  yawDeg: number;
}

export interface Seat {
  id: string;
  kind: SeatKind;
  /** The middle of the seat on the ground, and the way a sitter faces (degrees, 0 = +z). */
  ground: Vec3;
  yawDeg: number;
  /** Height of the seat's top above the ground (at rest). */
  seatHeightM: number;
  /** Where the character walks to before it sits. */
  approach: Vec3;
  /** Click volume: an upright cylinder round the seat. */
  click: { radiusM: number; heightM: number };
  /** For a swing or a seesaw: the pivot that carries the sitter. */
  ride: SeatRide | null;
}

export const SEATING = {
  /**
   * The character walks to this far in front of a seat before sitting down (clear of the seat's own
   * navigation obstacle and the walker's clearance).
   */
  approachM: 1.6,
  /**
   * Arrived when the walk ended this close to the approach point (the planner may stop a little
   * short where the grid is blocked).
   */
  arriveM: 0.8,
  bench: { clickRadiusM: 1, clickHeightM: 1, sitForwardM: 0.06 },
  swing: { clickRadiusM: 0.45, clickHeightM: 2.2 },
  seesaw: { clickRadiusM: 0.7, clickHeightM: 1.2 },
  /** Sitting down: the body slides and turns from where it stood onto the seat over this long. */
  sitDownS: 0.5,
  /** Riding a swing: the swing's arc, how long one swing takes, and how fast it builds up. */
  ride: { amplitudeDeg: 26, periodS: 2.8, buildUpS: 3 },
} as const;

/** Hip height of the adventurer when seated (model space): its knee height in the rest pose. */
export const SIT_HIP_HEIGHT_M =
  ADVENTURER_JOINTS.find((joint) => joint.name === "shinL")?.at.y ?? 0;

function ahead(point: Vec3, yawDeg: number, distance: number): Vec3 {
  const yaw = degToRad(yawDeg);
  return {
    x: point.x + Math.sin(yaw) * distance,
    y: point.y,
    z: point.z + Math.cos(yaw) * distance,
  };
}

/** A bench of the square or of the park: it faces `yawDeg` and is sat on from the front. */
function benchSeat(id: string, spot: { x: number; z: number; yawDeg?: number }): Seat {
  const yawDeg = spot.yawDeg ?? 0;
  const ground = ahead({ x: spot.x, y: 0, z: spot.z }, yawDeg, SEATING.bench.sitForwardM);
  return {
    id,
    kind: "bench",
    ground,
    yawDeg,
    seatHeightM: CLUTTER.bench.seatHeight,
    approach: ahead(ground, yawDeg, SEATING.approachM),
    click: { radiusM: SEATING.bench.clickRadiusM, heightM: SEATING.bench.clickHeightM },
    ride: null,
  };
}

function swingSeat(index: number, offsetX: number): Seat {
  const { item, seats, beamHeight } = SWING_SET;
  const ground = itemPoint(item, { x: offsetX, z: 0 });
  return {
    id: `${SWING_SEAT_PREFIX}${index}`,
    kind: "swing",
    ground,
    yawDeg: item.yawDeg,
    seatHeightM: seats.height,
    approach: ahead(ground, item.yawDeg, SEATING.approachM),
    click: { radiusM: SEATING.swing.clickRadiusM, heightM: SEATING.swing.clickHeightM },
    ride: {
      pivotName: PARK_NAMES.swingSeat(index),
      offset: { x: 0, y: seats.height - beamHeight, z: 0 },
      yawDeg: 0,
    },
  };
}

/**
 * One end of the seesaw: the sitter faces the middle of the plank, and is walked to from outside the
 * end. Both ends ride the same pivot, the plank.
 */
function seesawSeat(index: number): Seat {
  const { item, plank, seat, pivotHeight } = SEESAW;
  const side = index === 0 ? -1 : 1;
  const end = side * (plank.length / 2 - seat.length / 2);
  const ground = itemPoint(item, { x: end, z: 0 });
  const yawDeg = item.yawDeg - side * 90;
  const top = plank.thickness + seat.lift;
  return {
    id: `${SEESAW_SEAT_PREFIX}${index}`,
    kind: "seesaw",
    ground,
    yawDeg,
    seatHeightM: pivotHeight + end * Math.sin(SEESAW_REST_TILT) + top,
    // From outside the plank's end: the other way from where the sitter faces.
    approach: ahead(ground, yawDeg + 180, SEATING.approachM),
    click: { radiusM: SEATING.seesaw.clickRadiusM, heightM: SEATING.seesaw.clickHeightM },
    ride: {
      pivotName: PARK_NAMES.seesawPlank,
      offset: { x: end, y: top, z: 0 },
      yawDeg: -side * 90,
    },
  };
}

/** Every seat of the square, the garden, the park, the gym, the pier and the fun fair: the benches, the swings and the seesaw's two ends. */
export function deriveSeats(): Seat[] {
  return [
    ...BENCHES.map((spot, index) => benchSeat(`bench:${index}`, spot)),
    ...GARDEN_BENCHES.map((bench) => benchSeat(gardenBenchSeatId(bench.id), bench)),
    ...PARK_BENCHES.map((bench) => benchSeat(parkBenchSeatId(bench.id), bench)),
    ...GYM_BENCHES.map((bench) => benchSeat(gymBenchSeatId(bench.id), bench)),
    ...PIER_BENCHES.map((bench) => benchSeat(pierBenchSeatId(bench.id), bench)),
    ...LUNAPARK_BENCHES.map((bench) => benchSeat(lunaparkBenchSeatId(bench.id), bench)),
    ...swingSeatOffsets().map((offset, index) => swingSeat(index, offset)),
    seesawSeat(0),
    seesawSeat(1),
  ];
}

/** Heights of the test probe's click points: half way up a swing's chains, the middle of an animal. */
export const LIFE_PROBE_HEIGHT_M = { swing: 1.2, animal: 0.25 } as const;

/** Petting an animal: where the character stands, how long it pets, what follows. */
export const PETTING = {
  /** The character stops this far from the animal, facing it. */
  standOffM: 0.75,
  arriveM: 0.45,
  /** Seconds of crouching and stroking. */
  seconds: 2.2,
  /** Click volume round an animal (radius per metre of its body length, height). */
  click: { radiusM: 0.55, heightM: 0.7 },
  /** After petting, a cat follows the character for this long; a dog wags and follows too. */
  followS: 20,
  /** The heart over the animal: rises this far, lasts this long, size, colour. */
  heart: {
    riseM: 0.7,
    seconds: 1.8,
    sizeM: 0.5,
    liftM: 0.8,
    color: "#c8302a",
    /** The outline in a unit box (point at the bottom): a start and cubic curves (c1, c2, end). */
    outline: {
      start: { x: 0.5, y: 0.05 },
      curves: [
        [0.5, 0.05, 0.2, 0.3, 0, 0.55],
        [-0.12, 0.72, 0.05, 1, 0.27, 1],
        [0.4, 1, 0.48, 0.9, 0.5, 0.82],
        [0.52, 0.9, 0.6, 1, 0.73, 1],
        [0.95, 1, 1.12, 0.72, 1, 0.55],
        [0.8, 0.3, 0.5, 0.05, 0.5, 0.05],
      ],
      curveSegments: 6,
    },
  },
} as const;
