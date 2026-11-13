import { degToRad, type Vec3 } from "@/lib/geometry";

import { ADVENTURER_JOINTS } from "./adventurer";
import { SWING_SET, playgroundPoint, playgroundYawDeg, swingSeatOffsets } from "./playground";
import { BENCHES, CLUTTER } from "./props";

/**
 * The small pleasures of the square (stage 11): sitting on a bench, riding a swing, petting a cat
 * or a dog. A click on one of them walks the character there (an ordinary walk); on arrival the
 * character sits, swings or crouches and pets. Any new click ends it. Plain data.
 */

/** What a click on the square can aim at besides a house and the ground. */
export type SquareTarget = { kind: "seat"; seatId: string } | { kind: "animal"; animalId: string };

/** Ids of the swing seats start with this (the benches' with "bench:"). */
export const SWING_SEAT_PREFIX = "swing:";

export interface Seat {
  id: string;
  kind: "bench" | "swing";
  /** The middle of the seat on the ground, and the way a sitter faces (degrees, 0 = +z). */
  ground: Vec3;
  yawDeg: number;
  /** Height of the seat's top above the ground (at rest). */
  seatHeightM: number;
  /** Where the character walks to before it sits (in front of the seat). */
  approach: Vec3;
  /** Click volume: an upright cylinder round the seat. */
  click: { radiusM: number; heightM: number };
  /** For a swing: the name of its pivot object in the world, and the drop from pivot to seat top. */
  swing: { pivotName: string; dropM: number } | null;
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

function benchSeat(spot: (typeof BENCHES)[number], index: number): Seat {
  const yawDeg = spot.yawDeg ?? 0;
  const ground = ahead({ x: spot.x, y: 0, z: spot.z }, yawDeg, SEATING.bench.sitForwardM);
  return {
    id: `bench:${index}`,
    kind: "bench",
    ground,
    yawDeg,
    seatHeightM: CLUTTER.bench.seatHeight,
    approach: ahead(ground, yawDeg, SEATING.approachM),
    click: { radiusM: SEATING.bench.clickRadiusM, heightM: SEATING.bench.clickHeightM },
    swing: null,
  };
}

function swingSeat(index: number, offsetX: number, pivotName: string): Seat {
  const { item, seats, beamHeight } = SWING_SET;
  const yawDeg = playgroundYawDeg(item);
  const yaw = degToRad(item.yawDeg);
  // The seat's place in the corner frame: along the beam from the swing set's centre.
  const local = { x: item.at.x + Math.cos(yaw) * offsetX, z: item.at.z - Math.sin(yaw) * offsetX };
  const ground = playgroundPoint(local);
  return {
    id: `${SWING_SEAT_PREFIX}${index}`,
    kind: "swing",
    ground,
    yawDeg,
    seatHeightM: seats.height,
    approach: ahead(ground, yawDeg, SEATING.approachM),
    click: { radiusM: SEATING.swing.clickRadiusM, heightM: SEATING.swing.clickHeightM },
    swing: { pivotName, dropM: beamHeight - seats.height },
  };
}

/** Every seat of the square: the benches and the swings. */
export function deriveSeats(pivotName: (index: number) => string): Seat[] {
  return [
    ...BENCHES.map(benchSeat),
    ...swingSeatOffsets().map((offset, index) => swingSeat(index, offset, pivotName(index))),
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
    color: "#e8527a",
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
