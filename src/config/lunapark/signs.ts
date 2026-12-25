import { PALETTE } from "../palette";
import type { BulbSign } from "./decor";

/**
 * The Turkish signs on the placed models of the fun fair (stages 19B, 20B): they stand where the models'
 * English words were (taken off in the bake, `models.manifest.json`). Written in bulbs on a small
 * dark board (`tierSign`), in the frame of the model's place: metres after its scale, +z its front,
 * turned with it (`FAIR_PLACES`).
 */
export interface FairSignBoard {
  width: number;
  height: number;
  thickness: number;
}

export interface FairSignFace {
  /** The middle of the text. */
  at: { x: number; y: number; z: number };
  /** Degrees from the model's front: 0 the front, 90 its right side. */
  yawDeg: number;
  /** A dark board behind the text; absent where the model has one of its own. */
  board?: FairSignBoard;
  /** Two short posts from the board's bottom down this far (metres), to stand it on what is under it. */
  postsM?: number;
  sign: BulbSign;
  /**
   * Written in solid strokes on every tier, not in bulbs: small letters read better that way, and cost
   * a tenth of the triangles (the fair's own triangle cap has little room).
   */
  solid?: true;
  /** Left out on the low tier (the upper word of a sign that a phone writes in one). */
  fullOnly?: true;
  /**
   * What the low tier (phones) does differently: the text `scale` times as large, and where given
   * another place, turn, board and posts for it.
   */
  low?: { scale: number } & Partial<Pick<FairSignFace, "at" | "yawDeg" | "board" | "postsM">>;
}

export interface FairSign {
  /** The place it belongs to (`FairPlace.id`). */
  place: string;
  faces: readonly FairSignFace[];
}

const LIGHT = "#ffd479";

export const FAIR_SIGN_BOARD_COLOR = PALETTE.charcoal;
/** The bulbs stand this far in front of the middle of the text's plane (the board is behind it). */
export const FAIR_SIGN_LIFT_M = 0.02;
/** A sign's posts: square beams `sizeM` thick, each `spread` of the board's width off its middle. */
export const FAIR_SIGN_POSTS = { sizeM: 0.1, spread: 0.14, color: PALETTE.walnut } as const;

export const FAIR_SIGNS: readonly FairSign[] = [
  // Over the skull, in front of the crown of spikes; its posts reach down to the skull's crown.
  {
    place: "funhouse",
    faces: [
      {
        at: { x: 0, y: 6.4, z: 4.4 },
        yawDeg: 0,
        board: { width: 6.3, height: 1.3, thickness: 0.15 },
        postsM: 1.15,
        sign: { text: "KORKU EVİ", dotSpacingM: 0.11, dotRadiusM: 0.048, color: LIGHT },
        low: { scale: 1.15, board: { width: 7.1, height: 1.5, thickness: 0.15 } },
      },
    ],
  },
  // On the plaque over the tent's entrance (the model's own); a phone needs a board of its own there.
  {
    place: "tent",
    faces: [
      {
        at: { x: 0, y: 2.02, z: 4.57 },
        yawDeg: 0,
        sign: { text: "SİRK", dotSpacingM: 0.045, dotRadiusM: 0.021, color: LIGHT },
        low: {
          scale: 2.8,
          at: { x: 0, y: 2.4, z: 4.8 },
          board: { width: 3.3, height: 1.4, thickness: 0.12 },
        },
      },
    ],
  },
  // On the two panels the booth showed "TICKETS" on (painted dark in the bake). A phone has the
  // front name on a board over the roof.
  {
    place: "ticket-booth",
    faces: [
      {
        at: { x: 0.01, y: 2.87, z: 0.63 },
        yawDeg: 0,
        sign: { text: "BİLET", dotSpacingM: 0.045, dotRadiusM: 0.021, color: LIGHT },
        // A phone reads it only large and turned square to the arrival view, a step to the left of
        // the coaster's sign beside it.
        low: {
          scale: 3,
          yawDeg: 40,
          at: { x: -0.6, y: 4.05, z: 0.55 },
          board: { width: 4.2, height: 1.45, thickness: 0.12 },
          postsM: 0.3,
        },
      },
      {
        at: { x: 0.92, y: 2.87, z: -0.02 },
        yawDeg: 90,
        sign: { text: "BİLET", dotSpacingM: 0.03, dotRadiusM: 0.015, color: LIGHT },
        low: { scale: 1.5 },
      },
    ],
  },
  // On the banner over the claw machine's glass; a phone has it on a board over the roof.
  {
    place: "claw",
    faces: [
      {
        at: { x: 0, y: 2.27, z: 0.49 },
        yawDeg: 0,
        sign: { text: "KAPMACA", dotSpacingM: 0.023, dotRadiusM: 0.012, color: LIGHT },
        solid: true,
        low: {
          scale: 3.4,
          at: { x: 0, y: 3, z: 0.2 },
          yawDeg: 35,
          board: { width: 3.5, height: 0.8, thickness: 0.08 },
          postsM: 0.45,
        },
      },
    ],
  },
  // The food carts: a board on short posts over each one's roof or umbrella. The popcorn cart's
  // stands higher: the striped stall in front of it hid the lower word.
  {
    place: "cart-popcorn",
    faces: [
      {
        at: { x: -0.08, y: 4.04, z: 0.1 },
        yawDeg: 0,
        board: { width: 2.35, height: 0.45, thickness: 0.08 },
        sign: { text: "PATLAMIŞ", dotSpacingM: 0.045, dotRadiusM: 0.02, color: LIGHT },
        solid: true,
        // A phone cannot resolve two words this small: it writes "MISIR" alone, larger.
        fullOnly: true,
      },
      {
        at: { x: -0.08, y: 3.59, z: 0.1 },
        yawDeg: 0,
        board: { width: 1.55, height: 0.45, thickness: 0.08 },
        postsM: 1.2,
        sign: { text: "MISIR", dotSpacingM: 0.045, dotRadiusM: 0.02, color: LIGHT },
        solid: true,
        low: {
          scale: 2,
          at: { x: -0.08, y: 3.75, z: 0.1 },
          // Square to the arrival view, not to the cart: the same for the two carts below.
          yawDeg: -50,
          board: { width: 2.9, height: 0.85, thickness: 0.08 },
        },
      },
    ],
  },
  {
    place: "cart-coffee",
    faces: [
      {
        at: { x: 0, y: 2.9, z: 0.15 },
        yawDeg: 0,
        board: { width: 1.55, height: 0.5, thickness: 0.08 },
        postsM: 0.3,
        sign: { text: "KAHVE", dotSpacingM: 0.045, dotRadiusM: 0.02, color: LIGHT },
        solid: true,
        low: {
          scale: 2,
          at: { x: 0, y: 3.15, z: 0.15 },
          yawDeg: -15,
          board: { width: 2.9, height: 0.85, thickness: 0.08 },
        },
      },
    ],
  },
  {
    place: "cart-hotdog",
    faces: [
      {
        at: { x: 0.05, y: 2.95, z: 0 },
        yawDeg: 0,
        board: { width: 1.85, height: 0.55, thickness: 0.08 },
        postsM: 0.45,
        sign: { text: "SOSİSLİ", dotSpacingM: 0.04, dotRadiusM: 0.018, color: LIGHT },
        solid: true,
        low: {
          scale: 2,
          at: { x: 0.05, y: 3.25, z: 0 },
          yawDeg: 28,
          board: { width: 3.5, height: 0.95, thickness: 0.08 },
        },
      },
    ],
  },
];
