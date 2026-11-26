import type { Vec3 } from "@/lib/geometry";

import type { QualityTier } from "./quality";

/**
 * Cats and dogs that roam the square (stage 11). Plain data: metres, seconds, degrees, sRGB hex.
 * `src/three/builders/animals` builds each animal as one skinned mesh from boxes; the joints and
 * parts below are model space in the rest pose (+z the front, +y up, paws on y = 0), and each part
 * is bound rigidly to one joint, like the adventurer.
 */

export type AnimalKind = "cat" | "dog";

export const ANIMAL_JOINT_NAMES = [
  "body",
  "head",
  "tail1",
  "tail2",
  "legFL",
  "legFR",
  "legBL",
  "legBR",
] as const;
export type AnimalJoint = (typeof ANIMAL_JOINT_NAMES)[number];

/** Colour slots of a part: a variant fills them (coat, lighter accent, dark details, patches). */
export type AnimalColorSlot = "coat" | "accent" | "dark" | "patch" | "nose" | "collar";

/** Part width kept at the top and the bottom of a tapered part (1 = as wide as its box). */
export interface PartTaper {
  top: number;
  bottom: number;
}

export interface AnimalPart {
  joint: AnimalJoint;
  size: Vec3;
  /** Centre in model space (rest pose). */
  at: Vec3;
  color: AnimalColorSlot;
  /** Tilt about x (degrees), for ears and the tail. */
  tiltXDeg?: number;
  /** A small cone instead of a box (ears): radius = size.x / 2, height = size.y. */
  cone?: boolean;
  /** Chamfer the box's edges by this much (a plain box without it); not used with `cone`. */
  bevel?: number;
  /** Narrower at the top and/or bottom (needs `bevel`); `size` is the widest end. */
  taper?: PartTaper;
  /** Left/right copy: the part is mirrored across x (joint names ending L/R follow the side). */
  mirror?: boolean;
}

export interface AnimalBody {
  joints: Record<AnimalJoint, Vec3>;
  parts: readonly AnimalPart[];
  /** Length of a leg (joint to paw), for the walk and the lying pose. */
  legM: number;
}

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** Chamfer sizes (metres) of the animals' boxes; a limb or a tail also tapers (`PartTaper`). */
const CAT_BEVEL = { body: 0.035, head: 0.03, limb: 0.012, fine: 0.008 } as const;
const DOG_BEVEL = { body: 0.05, head: 0.04, limb: 0.02, fine: 0.012 } as const;
const taper = (top: number, bottom: number): PartTaper => ({ top, bottom });

export const CAT_BODY: AnimalBody = {
  legM: 0.16,
  joints: {
    body: at(0, 0.22, 0),
    head: at(0, 0.27, 0.19),
    tail1: at(0, 0.25, -0.2),
    tail2: at(0, 0.4, -0.23),
    legFL: at(0.055, 0.16, 0.14),
    legFR: at(-0.055, 0.16, 0.14),
    legBL: at(0.055, 0.16, -0.14),
    legBR: at(-0.055, 0.16, -0.14),
  },
  parts: [
    // Body: a rounded trunk with a heavier haunch, a pale belly and two tabby stripes.
    {
      joint: "body",
      size: at(0.15, 0.13, 0.4),
      at: at(0, 0.23, 0),
      color: "coat",
      bevel: CAT_BEVEL.body,
    },
    {
      joint: "body",
      size: at(0.16, 0.14, 0.16),
      at: at(0, 0.225, -0.12),
      color: "coat",
      bevel: CAT_BEVEL.body,
    },
    { joint: "body", size: at(0.12, 0.03, 0.3), at: at(0, 0.165, 0.02), color: "accent" },
    { joint: "body", size: at(0.155, 0.02, 0.05), at: at(0, 0.29, 0.06), color: "patch" },
    { joint: "body", size: at(0.155, 0.02, 0.05), at: at(0, 0.29, -0.06), color: "patch" },
    // Head: a rounded skull with cheeks, a neck with a collar, a muzzle, a nose, eyes, whiskers, and
    // pointed ears with a paler inside.
    {
      joint: "head",
      size: at(0.14, 0.12, 0.12),
      at: at(0, 0.31, 0.25),
      color: "coat",
      bevel: CAT_BEVEL.head,
      taper: taper(1, 0.86),
    },
    {
      joint: "head",
      size: at(0.11, 0.12, 0.1),
      at: at(0, 0.285, 0.2),
      color: "coat",
      bevel: CAT_BEVEL.head,
    },
    { joint: "head", size: at(0.125, 0.028, 0.115), at: at(0, 0.3, 0.2), color: "collar" },
    {
      joint: "head",
      size: at(0.08, 0.05, 0.04),
      at: at(0, 0.28, 0.32),
      color: "accent",
      bevel: CAT_BEVEL.fine,
    },
    { joint: "head", size: at(0.02, 0.02, 0.01), at: at(0, 0.295, 0.343), color: "nose" },
    {
      joint: "head",
      size: at(0.022, 0.022, 0.01),
      at: at(0.035, 0.33, 0.312),
      color: "dark",
      mirror: true,
    },
    {
      joint: "head",
      size: at(0.05, 0.003, 0.003),
      at: at(0.065, 0.288, 0.335),
      color: "accent",
      mirror: true,
    },
    {
      joint: "head",
      size: at(0.05, 0.003, 0.003),
      at: at(0.065, 0.278, 0.335),
      color: "accent",
      mirror: true,
    },
    {
      joint: "head",
      size: at(0.05, 0.07, 0.05),
      at: at(0.04, 0.4, 0.24),
      color: "coat",
      cone: true,
      mirror: true,
    },
    {
      joint: "head",
      size: at(0.03, 0.045, 0.03),
      at: at(0.04, 0.395, 0.25),
      color: "accent",
      cone: true,
      mirror: true,
    },
    // Tail: two tapering segments.
    {
      joint: "tail1",
      size: at(0.035, 0.17, 0.035),
      at: at(0, 0.32, -0.215),
      color: "coat",
      tiltXDeg: -12,
      bevel: CAT_BEVEL.fine,
      taper: taper(0.9, 1),
    },
    {
      joint: "tail2",
      size: at(0.032, 0.13, 0.032),
      at: at(0, 0.46, -0.24),
      color: "patch",
      bevel: CAT_BEVEL.fine,
      taper: taper(0.7, 1),
    },
    // Legs: tapering, with a thigh over each back leg and pale paws.
    {
      joint: "legFL",
      size: at(0.045, 0.17, 0.045),
      at: at(0.055, 0.085, 0.14),
      color: "coat",
      mirror: true,
      bevel: CAT_BEVEL.limb,
      taper: taper(1, 0.85),
    },
    {
      joint: "legBL",
      size: at(0.05, 0.17, 0.05),
      at: at(0.055, 0.085, -0.14),
      color: "coat",
      mirror: true,
      bevel: CAT_BEVEL.limb,
      taper: taper(1, 0.85),
    },
    {
      joint: "legBL",
      size: at(0.06, 0.1, 0.1),
      at: at(0.062, 0.19, -0.14),
      color: "coat",
      mirror: true,
      bevel: CAT_BEVEL.limb,
    },
    {
      joint: "legFL",
      size: at(0.047, 0.03, 0.05),
      at: at(0.055, 0.015, 0.145),
      color: "accent",
      mirror: true,
    },
    {
      joint: "legBL",
      size: at(0.052, 0.03, 0.055),
      at: at(0.055, 0.015, -0.135),
      color: "accent",
      mirror: true,
    },
  ],
};

export const DOG_BODY: AnimalBody = {
  legM: 0.3,
  joints: {
    body: at(0, 0.4, 0),
    head: at(0, 0.5, 0.3),
    tail1: at(0, 0.46, -0.3),
    tail2: at(0, 0.58, -0.38),
    legFL: at(0.085, 0.3, 0.21),
    legFR: at(-0.085, 0.3, 0.21),
    legBL: at(0.085, 0.3, -0.21),
    legBR: at(-0.085, 0.3, -0.21),
  },
  parts: [
    // Body: a long trunk, a deep chest, a strong haunch, a pale belly, a saddle patch, a collar.
    {
      joint: "body",
      size: at(0.22, 0.2, 0.56),
      at: at(0, 0.41, 0),
      color: "coat",
      bevel: DOG_BEVEL.body,
    },
    {
      joint: "body",
      size: at(0.23, 0.22, 0.2),
      at: at(0, 0.42, 0.17),
      color: "coat",
      bevel: DOG_BEVEL.body,
    },
    {
      joint: "body",
      size: at(0.23, 0.2, 0.2),
      at: at(0, 0.41, -0.17),
      color: "coat",
      bevel: DOG_BEVEL.body,
    },
    { joint: "body", size: at(0.18, 0.06, 0.3), at: at(0, 0.3, 0.1), color: "accent" },
    {
      joint: "body",
      size: at(0.225, 0.1, 0.16),
      at: at(0, 0.44, -0.08),
      color: "patch",
      bevel: DOG_BEVEL.fine,
    },
    { joint: "body", size: at(0.2, 0.04, 0.05), at: at(0, 0.48, 0.25), color: "collar" },
    // Head: a neck, a broad skull, a muzzle with a nose, eyes and hanging ears.
    {
      joint: "head",
      size: at(0.15, 0.18, 0.14),
      at: at(0, 0.52, 0.3),
      color: "coat",
      bevel: DOG_BEVEL.head,
    },
    {
      joint: "head",
      size: at(0.19, 0.17, 0.18),
      at: at(0, 0.56, 0.37),
      color: "coat",
      bevel: DOG_BEVEL.head,
      taper: taper(1, 0.88),
    },
    {
      joint: "head",
      size: at(0.11, 0.09, 0.13),
      at: at(0, 0.51, 0.51),
      color: "accent",
      bevel: DOG_BEVEL.fine,
    },
    { joint: "head", size: at(0.05, 0.04, 0.03), at: at(0, 0.54, 0.585), color: "nose" },
    {
      joint: "head",
      size: at(0.03, 0.03, 0.01),
      at: at(0.05, 0.6, 0.462),
      color: "dark",
      mirror: true,
    },
    {
      joint: "head",
      size: at(0.04, 0.13, 0.08),
      at: at(0.11, 0.55, 0.35),
      color: "dark",
      tiltXDeg: 10,
      mirror: true,
      bevel: DOG_BEVEL.fine,
      taper: taper(1, 0.8),
    },
    // Tail: two tapering segments.
    {
      joint: "tail1",
      size: at(0.045, 0.16, 0.045),
      at: at(0, 0.53, -0.34),
      color: "coat",
      tiltXDeg: -35,
      bevel: DOG_BEVEL.fine,
      taper: taper(0.85, 1),
    },
    {
      joint: "tail2",
      size: at(0.04, 0.12, 0.04),
      at: at(0, 0.63, -0.41),
      color: "accent",
      tiltXDeg: -20,
      bevel: DOG_BEVEL.fine,
      taper: taper(0.6, 1),
    },
    // Legs: tapering, a muscular shoulder or thigh above each, plain paws.
    {
      joint: "legFL",
      size: at(0.07, 0.3, 0.07),
      at: at(0.085, 0.15, 0.21),
      color: "coat",
      mirror: true,
      bevel: DOG_BEVEL.limb,
      taper: taper(1, 0.82),
    },
    {
      joint: "legBL",
      size: at(0.075, 0.3, 0.075),
      at: at(0.085, 0.15, -0.21),
      color: "coat",
      mirror: true,
      bevel: DOG_BEVEL.limb,
      taper: taper(1, 0.82),
    },
    {
      joint: "legFL",
      size: at(0.085, 0.14, 0.12),
      at: at(0.088, 0.27, 0.21),
      color: "coat",
      mirror: true,
      bevel: DOG_BEVEL.head,
    },
    {
      joint: "legBL",
      size: at(0.09, 0.14, 0.14),
      at: at(0.09, 0.27, -0.21),
      color: "coat",
      mirror: true,
      bevel: DOG_BEVEL.head,
    },
    {
      joint: "legFL",
      size: at(0.074, 0.05, 0.085),
      at: at(0.085, 0.025, 0.22),
      color: "accent",
      mirror: true,
    },
    {
      joint: "legBL",
      size: at(0.078, 0.05, 0.085),
      at: at(0.085, 0.025, -0.2),
      color: "accent",
      mirror: true,
    },
  ],
};

export const ANIMAL_BODIES: Record<AnimalKind, AnimalBody> = { cat: CAT_BODY, dog: DOG_BODY };

/** Coat colours: each animal picks one variant of its kind. */
export const ANIMAL_VARIANTS: Record<AnimalKind, readonly Record<AnimalColorSlot, string>[]> = {
  cat: [
    // Ginger tabby.
    {
      coat: "#d88a3e",
      accent: "#f4e3c6",
      dark: "#2a2420",
      patch: "#a85e24",
      nose: "#7a4a42",
      collar: "#d9483b",
    },
    // Black cat with a white chest.
    {
      coat: "#2b2b31",
      accent: "#e9e4da",
      dark: "#c7d64a",
      patch: "#2b2b31",
      nose: "#7a4a42",
      collar: "#d9483b",
    },
    // Grey tabby.
    {
      coat: "#8c8e94",
      accent: "#e6e1d8",
      dark: "#2a2420",
      patch: "#5d6066",
      nose: "#7a4a42",
      collar: "#3f6fb0",
    },
  ],
  dog: [
    // Brown dog with a red collar.
    {
      coat: "#9a6436",
      accent: "#e7cfa6",
      dark: "#5a3a22",
      patch: "#9a6436",
      nose: "#211a18",
      collar: "#d9483b",
    },
    // White dog with a black patch.
    {
      coat: "#efe7d8",
      accent: "#f8f2e8",
      dark: "#2e2a28",
      patch: "#2e2a28",
      nose: "#211a18",
      collar: "#3f6fb0",
    },
  ],
};

export interface AnimalSpec {
  id: string;
  kind: AnimalKind;
  /** Index into `ANIMAL_VARIANTS[kind]`. */
  variant: number;
  /** Where it starts (on the plaza, clear of everything) and its brain's seed. */
  start: { x: number; z: number };
  seed: number;
}

export const ANIMALS: readonly AnimalSpec[] = [
  { id: "cat:ginger", kind: "cat", variant: 0, start: { x: 6, z: 6 }, seed: 11 },
  { id: "cat:black", kind: "cat", variant: 1, start: { x: -6, z: -8 }, seed: 23 },
  { id: "cat:grey", kind: "cat", variant: 2, start: { x: 10, z: -3 }, seed: 37 },
  { id: "dog:brown", kind: "dog", variant: 0, start: { x: -5, z: 6 }, seed: 41 },
  { id: "dog:white", kind: "dog", variant: 1, start: { x: 4, z: -9 }, seed: 53 },
];

/** How many animals each tier shows (the first ones of `ANIMALS` of each kind). */
export const ANIMALS_PER_KIND: Record<QualityTier, Record<AnimalKind, number>> = {
  low: { cat: 1, dog: 1 },
  medium: { cat: 3, dog: 2 },
  high: { cat: 3, dog: 2 },
};

export interface AnimalGait {
  maxSpeedMps: number;
  accelerationMps2: number;
  decelerationMps2: number;
  /** Stride length: one full leg cycle per this many metres. */
  strideM: number;
  /** Swing of the legs (degrees). */
  legSwingDeg: number;
}

export interface AnimalBehaviour {
  walk: AnimalGait;
  run: AnimalGait;
  /** Seconds of each resting activity, and how likely each is after a walk (weights). */
  rests: readonly {
    activity: "idle" | "sit" | "lie" | "sniff";
    weight: number;
    seconds: readonly [number, number];
  }[];
  /** A wander goes this far (metres) from where the animal stands. */
  wanderM: readonly [number, number];
  /** Cats keep away: closer than `fromM` to the player, they run `toM` away. Null: no fleeing. */
  flee: { fromM: number; toM: number } | null;
  /**
   * Following the player: the chance at the end of a rest near them, how near that is, the gap it
   * keeps, how long it follows (also after being petted) and how often it re-plans.
   */
  follow: {
    chance: number;
    withinM: number;
    keepM: number;
    seconds: number;
    replanS: number;
  } | null;
}

export const ANIMAL_BEHAVIOUR: Record<AnimalKind, AnimalBehaviour> = {
  cat: {
    walk: {
      maxSpeedMps: 0.9,
      accelerationMps2: 3,
      decelerationMps2: 4,
      strideM: 0.32,
      legSwingDeg: 28,
    },
    run: {
      maxSpeedMps: 2.8,
      accelerationMps2: 9,
      decelerationMps2: 7,
      strideM: 0.6,
      legSwingDeg: 42,
    },
    rests: [
      { activity: "idle", weight: 3, seconds: [2, 5] },
      { activity: "sit", weight: 3, seconds: [5, 12] },
      { activity: "lie", weight: 2, seconds: [8, 18] },
    ],
    wanderM: [3, 9],
    flee: { fromM: 2.4, toM: 5 },
    // A cat never follows by itself (chance 0), only for a while after it was petted.
    follow: { chance: 0, withinM: 9, keepM: 1.3, seconds: 20, replanS: 0.6 },
  },
  dog: {
    walk: {
      maxSpeedMps: 1.3,
      accelerationMps2: 3,
      decelerationMps2: 4,
      strideM: 0.5,
      legSwingDeg: 30,
    },
    run: {
      maxSpeedMps: 3.2,
      accelerationMps2: 8,
      decelerationMps2: 7,
      strideM: 0.9,
      legSwingDeg: 40,
    },
    rests: [
      { activity: "idle", weight: 3, seconds: [2, 5] },
      { activity: "sit", weight: 2, seconds: [4, 9] },
      { activity: "sniff", weight: 3, seconds: [2, 4] },
    ],
    wanderM: [4, 11],
    flee: null,
    follow: { chance: 0.35, withinM: 9, keepM: 1.6, seconds: 8, replanS: 0.6 },
  },
};

/** Shared by all animals. */
export const ANIMAL_RULES = {
  /** A blocked escape is retried this many degrees to either side, then twice that, and so on. */
  fleeFanDeg: 30,
  /** Wander targets stay this far inside the plaza edge. */
  plazaInsetM: 3,
  /** Tries to find a free wander target before resting again. */
  targetTries: 8,
  /** A walking animal stops for a moment when the player is this close in front of it. */
  yieldM: 0.9,
  /** How quickly the pose follows a new activity (per second; smoothing). */
  poseRatePerS: 6,
  /** Turn smoothing and limits (like the character's). */
  turn: { smoothingPerS: 8, maxRateDegPerS: 420, slowdownAngleDeg: 80, minSpeedFactor: 0.3 },
  arriveEpsilonM: 0.03,
  minApproachSpeedMps: 0.25,
  /** The blob shadow under an animal: radius per metre of body length, darkness. */
  shadow: { radiusShare: 0.55, opacity: 0.32, segments: 12, lift: 0.012 },
} as const;
