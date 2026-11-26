import type { Vec3 } from "@/lib/geometry";

import { PALETTE } from "./palette";

/**
 * The procedural adventurer (docs/design/01-homepage-meydan.jpg, seen from behind: a dark navy long
 * coat, a tricorn hat, brown cross straps and belt, a sword at the hip, boots). Plain data: metres,
 * degrees, sRGB hex colours. `src/three/builders/createAdventurer.ts` turns it into one skinned mesh;
 * `src/three/character/pose.ts` moves the joints.
 *
 * Coordinates are model space in the rest pose: +x is the character's left, +y up, +z the front,
 * the soles on y = 0. A part is bound rigidly to one joint (no blending), so limbs overlap at the
 * joints and the coat skirt is split per leg: each half follows its thigh and never pokes through.
 *
 * Stage 15H: the body parts are chamfered, tapered boxes (see `BEVEL`) instead of plain cubes, and
 * the figure gained a face, a short beard, lapels, cuffs, brass buttons, gloves, boot soles and a
 * braided hat. Every added part stays inside the outline of the cube it replaced (or is a small
 * detail on it), so the joints, the pivots and every pose and fit number are untouched.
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

/**
 * Masculine, matte, earthy (owner's palette rule): a navy coat, leather belts, brass buttons,
 * charcoal trousers and walnut boots, from the shared `PALETTE` where a colour exists there.
 */
export const ADVENTURER_PALETTE = {
  coat: "#2b3f6b",
  coatDark: PALETTE.navy,
  trim: "#3f5a8c",
  hat: "#1b2338",
  hatBand: "#8a6a2c",
  leather: PALETTE.leather,
  leatherDark: "#3a2618",
  gold: PALETTE.brass,
  skin: "#c9996f",
  hair: "#2b1b12",
  beard: "#3a281c",
  breeches: PALETTE.charcoal,
  boot: PALETTE.walnut,
  steel: "#cfd5de",
  scabbard: "#33231a",
  eye: "#1a1210",
  eyeWhite: "#d9d3c4",
  lip: "#8a5a48",
  shirt: "#cfc6b0",
} as const;

export type PaletteKey = keyof typeof ADVENTURER_PALETTE;

/** Chamfer sizes (metres) of the body's boxes: how round a part reads. */
export const BEVEL = { fine: 0.006, soft: 0.014, round: 0.03 } as const;

/** Part width kept at the top and the bottom of a tapered part (1 = as wide as its box). */
export interface PartTaper {
  top: number;
  bottom: number;
}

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
  /** Chamfer the edges by this much (a plain box without it). */
  bevel?: number;
  /** Narrower at the top and/or bottom; the box `size` is the widest end. */
  taper?: PartTaper;
}

/** Which way a prism's axis points: up (a hat), forwards (a coat button) or sideways (a cuff button). */
export type PrismAxis = "x" | "y" | "z";

export interface PrismPart extends PartBase {
  shape: "prism";
  radiusTop: number;
  radiusBottom: number;
  height: number;
  segments: number;
  axis: PrismAxis;
}

/**
 * A hat brim: a triangle (`radius` from its centre to a corner, one corner to the front) whose
 * corners stay at the part's height while the middle of every edge is lifted by `lift`; `thickness`
 * is the gap between its upper and lower sheet. `edge` colours the braid that closes the gap.
 */
export interface TricornPart extends PartBase {
  shape: "tricorn";
  radius: number;
  lift: number;
  thickness: number;
  edge: PaletteKey;
}

export type AdventurerPart = BoxPart | PrismPart | TricornPart;

type BoxExtra = Partial<PartBase> & { rotZ?: number; bevel?: number; taper?: PartTaper };

const box = (
  bone: string,
  size: Vec3,
  position: Vec3,
  color: PaletteKey,
  extra: BoxExtra = {},
): BoxPart => ({ shape: "box", bone, size, at: position, color, ...extra });

const prism = (
  bone: string,
  radii: readonly [number, number],
  height: number,
  segments: number,
  position: Vec3,
  color: PaletteKey,
  extra: Partial<PartBase> & { axis?: PrismAxis } = {},
): PrismPart => ({
  shape: "prism",
  bone,
  radiusTop: radii[0],
  radiusBottom: radii[1],
  height,
  segments,
  at: position,
  color,
  ...extra,
  axis: extra.axis ?? "y",
});

const tricorn = (
  bone: string,
  radius: number,
  lift: number,
  thickness: number,
  position: Vec3,
  color: PaletteKey,
  edge: PaletteKey,
): TricornPart => ({
  shape: "tricorn",
  bone,
  radius,
  lift,
  thickness,
  at: position,
  color,
  edge,
});

/** The straps cross on the chest and the back: two boxes tilted the opposite way. */
const STRAP_ANGLE_RAD = 0.62;
const STRAP_Z = 0.14;
const STRAP_SIZE = at(0.06, 0.58, 0.015);

const SWORD_TILT: PartTilt = { xDeg: 40, zDeg: 8 };
const SWORD_X = 0.24;
const SWORD_Z = 0;
const MIRROR = { mirror: true } as const;
const SWORD = { tilt: SWORD_TILT } as const;

/** Sides of a hat's round parts and of a brass button. */
const HAT_SEGMENTS = 8;
const BUTTON_SEGMENTS = 6;
const BUTTON_RADIUS = 0.012;
const BUTTON_HEIGHT = 0.012;

const taper = (top: number, bottom: number): PartTaper => ({ top, bottom });

/** A brass button on the front of the coat, on a cuff or on the back. */
const button = (
  bone: string,
  position: Vec3,
  axis: PrismAxis,
  extra: Partial<PartBase> = {},
): PrismPart =>
  prism(bone, [BUTTON_RADIUS, BUTTON_RADIUS], BUTTON_HEIGHT, BUTTON_SEGMENTS, position, "gold", {
    ...extra,
    axis,
  });

export const ADVENTURER_PARTS: readonly AdventurerPart[] = [
  // Legs (each pair: left and right): charcoal trousers, the coat skirt with a facing at its hem,
  // walnut boots with a folded cuff, a buckle, a sole and a rounded toe.
  box("thigh", at(0.14, 0.46, 0.16), at(0.11, 0.69, 0), "breeches", MIRROR),
  box("thigh", at(0.24, 0.5, 0.27), at(0.125, 0.73, 0), "coat", {
    ...MIRROR,
    bevel: BEVEL.soft,
    taper: taper(0.9, 1),
  }),
  box("thigh", at(0.25, 0.04, 0.28), at(0.125, 0.5, 0), "trim", { ...MIRROR }),
  box("shin", at(0.12, 0.2, 0.14), at(0.11, 0.36, 0), "breeches", MIRROR),
  box("shin", at(0.15, 0.34, 0.17), at(0.11, 0.26, 0), "boot", {
    ...MIRROR,
    bevel: BEVEL.soft,
    taper: taper(1, 0.9),
  }),
  box("shin", at(0.18, 0.07, 0.2), at(0.11, 0.415, 0), "leatherDark", {
    ...MIRROR,
    bevel: BEVEL.soft,
  }),
  box("shin", at(0.034, 0.04, 0.012), at(0.11, 0.415, 0.103), "gold", {
    ...MIRROR,
  }),
  box("foot", at(0.15, 0.09, 0.29), at(0.11, 0.045, 0.06), "boot", {
    ...MIRROR,
    bevel: BEVEL.soft,
  }),
  box("foot", at(0.156, 0.022, 0.296), at(0.11, 0.011, 0.06), "leatherDark", {
    ...MIRROR,
  }),

  // Hips, coat body, collar, belt, buckle.
  box("hips", at(0.3, 0.12, 0.2), at(0, 0.96, 0), "coat", { bevel: BEVEL.soft }),
  box("torso", at(0.41, 0.34, 0.25), at(0, 1.19, 0), "coat", {
    bevel: BEVEL.soft,
    taper: taper(1, 0.93),
  }),
  box("torso", at(0.5, 0.18, 0.26), at(0, 1.4, 0), "coat", {
    bevel: BEVEL.round,
    taper: taper(1, 0.86),
  }),
  box("torso", at(0.26, 0.07, 0.21), at(0, 1.5, 0), "coatDark", { bevel: BEVEL.soft }),
  box("torso", at(0.4, 0.07, 0.26), at(0, 1.07, 0), "leather", { bevel: BEVEL.fine }),
  box("torso", at(0.07, 0.065, 0.018), at(0, 1.07, 0.135), "gold", { bevel: BEVEL.fine }),
  box("torso", at(0.01, 0.045, 0.006), at(0, 1.07, 0.1445), "leatherDark"),

  // Lapels folded back from the shirt, and two buttons below the straps.
  box("torso", at(0.075, 0.27, 0.02), at(0.07, 1.335, 0.128), "coatDark", {
    ...MIRROR,
    rotZ: -0.2,
    bevel: BEVEL.fine,
  }),
  box("torso", at(0.07, 0.24, 0.01), at(0, 1.34, 0.127), "shirt"),
  button("torso", at(0, 1.185, 0.128), "z"),
  button("torso", at(0, 1.145, 0.128), "z"),

  // The cross straps, chest and back, and the brass ring where the chest straps meet.
  box("torso", STRAP_SIZE, at(0, 1.26, STRAP_Z), "leather", { rotZ: STRAP_ANGLE_RAD }),
  box("torso", STRAP_SIZE, at(0, 1.26, STRAP_Z), "leather", { rotZ: -STRAP_ANGLE_RAD }),
  box("torso", STRAP_SIZE, at(0, 1.26, -STRAP_Z), "leather", { rotZ: STRAP_ANGLE_RAD }),
  box("torso", STRAP_SIZE, at(0, 1.26, -STRAP_Z), "leather", { rotZ: -STRAP_ANGLE_RAD }),
  box("torso", at(0.036, 0.036, 0.01), at(0, 1.26, 0.152), "gold", { rotZ: Math.PI / 4 }),

  // The long coat's back tail: two panels with a vent between them, a facing and two buttons.
  box("coatTail", at(0.095, 0.48, 0.05), at(0.055, 0.74, -0.14), "coatDark", {
    ...MIRROR,
    bevel: BEVEL.soft,
    taper: taper(0.9, 1),
  }),
  box("coatTail", at(0.095, 0.03, 0.052), at(0.055, 0.515, -0.14), "trim", {
    ...MIRROR,
  }),
  button("coatTail", at(0.07, 0.95, -0.168), "z", MIRROR),

  // Skirt buttons, down the front edge of each half of the coat.
  button("thigh", at(0.05, 0.93, 0.138), "z", MIRROR),
  button("thigh", at(0.05, 0.84, 0.138), "z", MIRROR),
  button("thigh", at(0.05, 0.75, 0.138), "z", MIRROR),

  // Head: face, ears, nose, eyes, brows, short beard, moustache, hair and ponytail.
  box("head", at(0.19, 0.22, 0.2), at(0, 1.62, 0), "skin", {
    bevel: BEVEL.round,
    taper: taper(1, 0.88),
  }),
  box("head", at(0.02, 0.05, 0.035), at(0.1, 1.615, -0.035), "skin", MIRROR),
  box("head", at(0.04, 0.055, 0.045), at(0, 1.597, 0.115), "skin", {
    bevel: BEVEL.fine,
    taper: taper(0.7, 1),
  }),
  box("head", at(0.032, 0.02, 0.01), at(0.045, 1.642, 0.1), "eyeWhite", MIRROR),
  box("head", at(0.014, 0.018, 0.008), at(0.045, 1.642, 0.1065), "eye", MIRROR),
  box("head", at(0.056, 0.014, 0.016), at(0.045, 1.668, 0.1), "beard", { ...MIRROR, rotZ: 0.2 }),
  box("head", at(0.206, 0.045, 0.146), at(0, 1.5305, 0.033), "beard", {
    bevel: BEVEL.soft,
    taper: taper(1, 0.82),
  }),
  box("head", at(0.085, 0.02, 0.018), at(0, 1.578, 0.105), "beard", { bevel: BEVEL.fine }),
  box("head", at(0.04, 0.008, 0.006), at(0, 1.5605, 0.1005), "lip"),
  box("head", at(0.012, 0.07, 0.06), at(0.1, 1.585, 0.06), "beard", MIRROR),
  box("head", at(0.2, 0.2, 0.08), at(0, 1.64, -0.1), "hair", { bevel: BEVEL.soft }),
  box("head", at(0.012, 0.08, 0.13), at(0.1, 1.67, -0.03), "hair", MIRROR),
  box("head", at(0.08, 0.16, 0.07), at(0, 1.5, -0.15), "hair", {
    bevel: BEVEL.soft,
    taper: taper(1, 0.55),
  }),
  box("head", at(0.085, 0.02, 0.075), at(0, 1.575, -0.15), "leatherDark"),

  // The tricorn hat: a triangular brim, its corners low and its three edges folded up, one corner
  // to the front, closed by a braid; a crown and a band.
  tricorn("head", 0.36, 0.075, 0.02, at(0, 1.69, -0.06), "hat", "hatBand"),
  prism("head", [0.115, 0.135], 0.085, HAT_SEGMENTS, at(0, 1.7575, -0.01), "hat"),
  prism("head", [0.142, 0.142], 0.025, HAT_SEGMENTS, at(0, 1.7, -0.01), "hatBand"),

  // Arms: a rounded sleeve, an epaulette, a facing with a button, a leather glove and its thumb.
  box("upperArm", at(0.14, 0.34, 0.15), at(0.29, 1.27, 0), "coat", {
    ...MIRROR,
    bevel: BEVEL.soft,
    taper: taper(1, 0.86),
  }),
  box("upperArm", at(0.17, 0.1, 0.17), at(0.29, 1.43, 0), "coatDark", {
    ...MIRROR,
    bevel: BEVEL.round,
  }),
  box("forearm", at(0.12, 0.24, 0.13), at(0.29, 0.99, 0), "coat", {
    ...MIRROR,
    bevel: BEVEL.soft,
    taper: taper(1, 0.88),
  }),
  box("forearm", at(0.135, 0.05, 0.145), at(0.29, 0.885, 0), "trim", {
    ...MIRROR,
  }),
  button("forearm", at(0.3625, 0.885, 0), "x", MIRROR),
  // The glove comes first among the forearm's leather parts: `config/park/fit.ts` reads its height.
  box("forearm", at(0.09, 0.1, 0.1), at(0.29, 0.81, 0.005), "leather", {
    ...MIRROR,
    bevel: BEVEL.soft,
    taper: taper(1, 0.88),
  }),
  box("forearm", at(0.03, 0.055, 0.035), at(0.24, 0.825, 0.04), "leather", MIRROR),

  // The sword at the left hip: drawn hanging straight down, then tilted back about its joint. A
  // tapering scabbard with a brass chape and throat, a belt loop and a ring, a guard, grip, pommel.
  box("sword", at(0.05, 0.76, 0.06), at(SWORD_X, 0.6, SWORD_Z), "scabbard", {
    ...SWORD,
    bevel: BEVEL.fine,
    taper: taper(1, 0.6),
  }),
  box("sword", at(0.055, 0.06, 0.065), at(SWORD_X, 0.22, SWORD_Z), "gold", SWORD),
  box("sword", at(0.058, 0.015, 0.068), at(SWORD_X, 0.6, SWORD_Z), "gold", SWORD),
  box("sword", at(0.056, 0.08, 0.066), at(SWORD_X, 0.88, SWORD_Z), "leatherDark", SWORD),
  box("sword", at(0.06, 0.05, 0.07), at(SWORD_X, 0.96, SWORD_Z), "gold", SWORD),
  box("sword", at(0.18, 0.03, 0.05), at(SWORD_X, 1.03, SWORD_Z), "gold", SWORD),
  box("sword", at(0.035, 0.13, 0.035), at(SWORD_X, 1.115, SWORD_Z), "leatherDark", SWORD),
  box("sword", at(0.055, 0.05, 0.055), at(SWORD_X, 1.205, SWORD_Z), "gold", SWORD),

  // The satchel on the right hip, with a flap and a brass clasp.
  box("satchel", at(0.07, 0.22, 0.2), at(-0.27, 0.86, -0.1), "leather", { bevel: BEVEL.soft }),
  box("satchel", at(0.075, 0.04, 0.21), at(-0.27, 0.965, -0.1), "leatherDark"),
  box("satchel", at(0.012, 0.04, 0.03), at(-0.3085, 0.93, -0.1), "gold"),
];

/** Budget of the adventurer's merged geometry (checked by its unit test). */
export const ADVENTURER_BUDGET = { triangles: 2500, meshes: 4 } as const;
