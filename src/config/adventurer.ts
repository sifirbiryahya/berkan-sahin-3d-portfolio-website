import type { Vec3 } from "@/lib/geometry";

/**
 * The procedural adventurer (docs/design/01-homepage-meydan.jpg, seen from behind: a dark navy long
 * coat, a tricorn hat, brown cross straps and belt, a sword at the hip, boots). Plain data: metres,
 * degrees, sRGB hex colours. `src/three/builders/createAdventurer.ts` turns it into one skinned mesh;
 * `src/three/character/pose.ts` moves the joints.
 *
 * Coordinates are model space in the rest pose: +x is the character's left, +y up, +z the front,
 * the soles on y = 0. A part is bound rigidly to one joint (no blending), so limbs overlap at the
 * joints and the coat skirt is split per leg: each half follows its thigh and never pokes through.
 */

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** Every joint, parents first. The first one is the root. */
export const ADVENTURER_JOINTS = [
  { name: "hips", parent: null, at: at(0, 0.92, 0) },
  { name: "torso", parent: "hips", at: at(0, 1.02, 0) },
  { name: "head", parent: "torso", at: at(0, 1.5, 0) },
  { name: "upperArmL", parent: "torso", at: at(0.29, 1.42, 0) },
  { name: "forearmL", parent: "upperArmL", at: at(0.29, 1.12, 0) },
  { name: "upperArmR", parent: "torso", at: at(-0.29, 1.42, 0) },
  { name: "forearmR", parent: "upperArmR", at: at(-0.29, 1.12, 0) },
  { name: "thighL", parent: "hips", at: at(0.11, 0.92, 0) },
  { name: "shinL", parent: "thighL", at: at(0.11, 0.46, 0) },
  { name: "footL", parent: "shinL", at: at(0.11, 0.09, 0) },
  { name: "thighR", parent: "hips", at: at(-0.11, 0.92, 0) },
  { name: "shinR", parent: "thighR", at: at(-0.11, 0.46, 0) },
  { name: "footR", parent: "shinR", at: at(-0.11, 0.09, 0) },
  { name: "coatTail", parent: "hips", at: at(0, 0.98, -0.12) },
  { name: "sword", parent: "hips", at: at(0.24, 1, 0) },
  { name: "satchel", parent: "hips", at: at(-0.21, 1, -0.06) },
] as const;

export type JointName = (typeof ADVENTURER_JOINTS)[number]["name"];

/** Lengths the walk needs to keep the planted foot on the ground (hip to knee, knee to ankle). */
export const ADVENTURER_LEG = { thighM: 0.46, shinM: 0.37 } as const;

export const ADVENTURER_PALETTE = {
  coat: "#2b3f6b",
  coatDark: "#1d2c4d",
  trim: "#6f8bb8",
  hat: "#1b2338",
  hatBand: "#8a6a2c",
  leather: "#8a5530",
  leatherDark: "#53321c",
  gold: "#e0ae48",
  skin: "#e2b28b",
  hair: "#2b1b12",
  breeches: "#5a4c3d",
  boot: "#47301d",
  steel: "#cfd5de",
  scabbard: "#33231a",
  eye: "#1a1210",
} as const;

export type PaletteKey = keyof typeof ADVENTURER_PALETTE;

/** A part is turned about its joint after it was placed (the sword hangs back from the belt). */
export interface PartTilt {
  /** Pitch: positive swings the lower end backwards. */
  xDeg: number;
  /** Roll: positive swings the lower end towards +x. */
  zDeg: number;
}

interface PartBase {
  /** The joint it follows. With `mirror`, the base name without the side ("thigh" -> thighL/R). */
  bone: string;
  /** Centre of the part. With `mirror`, the +x side; the -x copy is made from it. */
  at: Vec3;
  color: PaletteKey;
  /** Make a second copy on the other side (x negated) bound to the right-hand joint. */
  mirror?: boolean;
  /** Turns the whole part about its joint (the joint's own position is the pivot). */
  tilt?: PartTilt;
}

export interface BoxPart extends PartBase {
  shape: "box";
  size: Vec3;
  /** Rotation about z in radians (cross straps). */
  rotZ?: number;
}

export interface PrismPart extends PartBase {
  shape: "prism";
  radiusTop: number;
  radiusBottom: number;
  height: number;
  segments: number;
}

/**
 * A hat brim: a triangle (`radius` from its centre to a corner, one corner to the front) whose
 * corners stay at the part's height while the middle of every edge is lifted by `lift`; `thickness`
 * is the gap between its upper and lower sheet.
 */
export interface TricornPart extends PartBase {
  shape: "tricorn";
  radius: number;
  lift: number;
  thickness: number;
}

export type AdventurerPart = BoxPart | PrismPart | TricornPart;

const box = (
  bone: string,
  size: Vec3,
  position: Vec3,
  color: PaletteKey,
  extra: Partial<PartBase> & { rotZ?: number } = {},
): BoxPart => ({ shape: "box", bone, size, at: position, color, ...extra });

const prism = (
  bone: string,
  radii: readonly [number, number],
  height: number,
  segments: number,
  position: Vec3,
  color: PaletteKey,
): PrismPart => ({
  shape: "prism",
  bone,
  radiusTop: radii[0],
  radiusBottom: radii[1],
  height,
  segments,
  at: position,
  color,
});

const tricorn = (
  bone: string,
  radius: number,
  lift: number,
  thickness: number,
  position: Vec3,
  color: PaletteKey,
): TricornPart => ({ shape: "tricorn", bone, radius, lift, thickness, at: position, color });

/** The straps cross on the chest and the back: two boxes tilted the opposite way. */
const STRAP_ANGLE_RAD = 0.62;
const STRAP_Z = 0.132;
const STRAP_SIZE = at(0.06, 0.58, 0.015);

const SWORD_TILT: PartTilt = { xDeg: 40, zDeg: 8 };
const SWORD_X = 0.24;
const SWORD_Z = 0;
const MIRROR = { mirror: true } as const;

export const ADVENTURER_PARTS: readonly AdventurerPart[] = [
  // Legs (each pair: left and right).
  box("thigh", at(0.14, 0.46, 0.16), at(0.11, 0.69, 0), "breeches", MIRROR),
  box("thigh", at(0.24, 0.5, 0.27), at(0.125, 0.73, 0), "coat", MIRROR),
  box("thigh", at(0.25, 0.04, 0.28), at(0.125, 0.5, 0), "trim", MIRROR),
  box("shin", at(0.12, 0.2, 0.14), at(0.11, 0.36, 0), "breeches", MIRROR),
  box("shin", at(0.15, 0.34, 0.17), at(0.11, 0.26, 0), "boot", MIRROR),
  box("shin", at(0.18, 0.07, 0.2), at(0.11, 0.415, 0), "leatherDark", MIRROR),
  box("foot", at(0.15, 0.09, 0.29), at(0.11, 0.045, 0.06), "boot", MIRROR),

  // Hips, coat body, collar, belt, buckle.
  box("hips", at(0.3, 0.12, 0.2), at(0, 0.96, 0), "coat"),
  box("torso", at(0.41, 0.34, 0.25), at(0, 1.19, 0), "coat"),
  box("torso", at(0.5, 0.18, 0.26), at(0, 1.4, 0), "coat"),
  box("torso", at(0.26, 0.07, 0.21), at(0, 1.5, 0), "coatDark"),
  box("torso", at(0.03, 0.4, 0.01), at(0, 1.19, 0.125), "trim"),
  box("torso", at(0.4, 0.07, 0.26), at(0, 1.07, 0), "leather"),
  box("torso", at(0.07, 0.07, 0.02), at(0, 1.07, 0.135), "gold"),

  // The cross straps, chest and back.
  box("torso", STRAP_SIZE, at(0, 1.26, STRAP_Z), "leather", { rotZ: STRAP_ANGLE_RAD }),
  box("torso", STRAP_SIZE, at(0, 1.26, STRAP_Z), "leather", { rotZ: -STRAP_ANGLE_RAD }),
  box("torso", STRAP_SIZE, at(0, 1.26, -STRAP_Z), "leather", { rotZ: STRAP_ANGLE_RAD }),
  box("torso", STRAP_SIZE, at(0, 1.26, -STRAP_Z), "leather", { rotZ: -STRAP_ANGLE_RAD }),

  // The long coat's back tail.
  box("coatTail", at(0.2, 0.48, 0.05), at(0, 0.74, -0.14), "coatDark"),

  // Head: face, nose, eyes, ponytail.
  box("head", at(0.19, 0.22, 0.2), at(0, 1.62, 0), "skin"),
  box("head", at(0.04, 0.05, 0.04), at(0, 1.6, 0.115), "skin"),
  box("head", at(0.03, 0.035, 0.01), at(0.045, 1.64, 0.101), "eye", MIRROR),
  box("head", at(0.2, 0.2, 0.08), at(0, 1.64, -0.1), "hair"),
  box("head", at(0.08, 0.16, 0.07), at(0, 1.5, -0.15), "hair"),

  // The tricorn hat: a triangular brim, its corners low and its three edges folded up, one corner
  // to the front; a crown and a band.
  tricorn("head", 0.36, 0.075, 0.02, at(0, 1.69, -0.06), "hat"),
  prism("head", [0.115, 0.135], 0.085, 6, at(0, 1.7575, -0.01), "hat"),
  prism("head", [0.142, 0.142], 0.025, 6, at(0, 1.7, -0.01), "hatBand"),

  // Arms.
  box("upperArm", at(0.14, 0.34, 0.15), at(0.29, 1.27, 0), "coat", MIRROR),
  box("upperArm", at(0.17, 0.1, 0.17), at(0.29, 1.43, 0), "coatDark", MIRROR),
  box("forearm", at(0.12, 0.24, 0.13), at(0.29, 0.99, 0), "coat", MIRROR),
  box("forearm", at(0.135, 0.05, 0.145), at(0.29, 0.885, 0), "trim", MIRROR),
  box("forearm", at(0.09, 0.1, 0.1), at(0.29, 0.81, 0.005), "leather", MIRROR),

  // The sword at the left hip: drawn hanging straight down, then tilted back about its joint.
  box("sword", at(0.05, 0.76, 0.06), at(SWORD_X, 0.6, SWORD_Z), "scabbard", { tilt: SWORD_TILT }),
  box("sword", at(0.055, 0.06, 0.065), at(SWORD_X, 0.22, SWORD_Z), "gold", { tilt: SWORD_TILT }),
  box("sword", at(0.06, 0.05, 0.07), at(SWORD_X, 0.96, SWORD_Z), "gold", { tilt: SWORD_TILT }),
  box("sword", at(0.18, 0.03, 0.05), at(SWORD_X, 1.03, SWORD_Z), "gold", { tilt: SWORD_TILT }),
  box("sword", at(0.035, 0.13, 0.035), at(SWORD_X, 1.115, SWORD_Z), "leatherDark", {
    tilt: SWORD_TILT,
  }),
  box("sword", at(0.055, 0.05, 0.055), at(SWORD_X, 1.205, SWORD_Z), "gold", { tilt: SWORD_TILT }),

  // The satchel on the right hip.
  box("satchel", at(0.07, 0.22, 0.2), at(-0.27, 0.86, -0.1), "leather"),
  box("satchel", at(0.075, 0.04, 0.21), at(-0.27, 0.965, -0.1), "leatherDark"),
];

/** Budget of the adventurer's merged geometry (checked by its unit test). */
export const ADVENTURER_BUDGET = { triangles: 1500, meshes: 4 } as const;
