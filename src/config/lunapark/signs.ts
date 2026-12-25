import { PALETTE } from "../palette";
import type { BulbSign } from "./decor";

/**
 * The Turkish signs on the placed models of the fun fair (stage 19B): they stand where the models'
 * English words were (taken off in the bake, `models.manifest.json`). Written in bulbs on a small
 * dark board (`tierSign`), in the frame of the model's place: metres after its scale, +z its front,
 * turned with it (`FAIR_PLACES`).
 */
export interface FairSignFace {
  /** The middle of the text. */
  at: { x: number; y: number; z: number };
  /** Degrees from the model's front: 0 the front, 90 its right side. */
  yawDeg: number;
  /** A dark board behind the text; absent where the model has one of its own. */
  board?: { width: number; height: number; thickness: number };
  sign: BulbSign;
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

export const FAIR_SIGNS: readonly FairSign[] = [
  // Over the skull, in front of the crown of spikes.
  {
    place: "funhouse",
    faces: [
      {
        at: { x: 0, y: 6.3, z: 4.4 },
        yawDeg: 0,
        board: { width: 6.3, height: 1.05, thickness: 0.15 },
        sign: { text: "KORKU EVİ", dotSpacingM: 0.11, dotRadiusM: 0.048, color: LIGHT },
      },
    ],
  },
  // On the plaque over the tent's entrance (the model's own).
  {
    place: "tent",
    faces: [
      {
        at: { x: 0, y: 2.02, z: 4.57 },
        yawDeg: 0,
        sign: { text: "SİRK", dotSpacingM: 0.045, dotRadiusM: 0.021, color: LIGHT },
      },
    ],
  },
  // On the two panels the booth showed "TICKETS" on (painted dark in the bake).
  {
    place: "ticket-booth",
    faces: [
      {
        at: { x: 0.01, y: 2.87, z: 0.63 },
        yawDeg: 0,
        sign: { text: "BİLET", dotSpacingM: 0.045, dotRadiusM: 0.021, color: LIGHT },
      },
      {
        at: { x: 0.92, y: 2.87, z: -0.02 },
        yawDeg: 90,
        sign: { text: "BİLET", dotSpacingM: 0.03, dotRadiusM: 0.015, color: LIGHT },
      },
    ],
  },
  // On the banner over the claw machine's glass.
  {
    place: "claw",
    faces: [
      {
        at: { x: 0, y: 2.27, z: 0.49 },
        yawDeg: 0,
        sign: { text: "KAPMACA", dotSpacingM: 0.023, dotRadiusM: 0.012, color: LIGHT },
      },
    ],
  },
];
