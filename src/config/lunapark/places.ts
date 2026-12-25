import { FAIR_MODELS } from "../models";
import { PALETTE } from "../palette";

/**
 * The things that stand in the fun fair (stage 18): the tent and the fun house, the ticket booth, the
 * stalls, the food carts, the claw machine, the basketball game and the bunches of balloons. Each is
 * a model of `FAIR_MODELS` placed on the ground; the builders, the obstacles of the navigation grid
 * and the night's pools of light all read this one list. World coordinates, metres, sRGB hex colours.
 */
export interface FairPlace {
  id: string;
  model: string;
  x: number;
  z: number;
  /** Degrees: 0 the front looks south (+z), 90 east (+x), -90 west. */
  yawDeg: number;
  scale: number;
  /** The model's own width and depth (before the turn, after the scale), solid for walkers. */
  footprint: { width: number; depth: number };
  heightM: number;
  /** Drawn in its place when its model did not load: a box, or a round tent with a pointed roof. */
  standIn: { shape: "box" | "tent"; color: string };
  /** A pool of light on the ground in front of it at night: how far in front and how wide. */
  light?: { frontM: number; radiusM: number };
}

export const FAIR_PLACES: readonly FairPlace[] = [
  {
    id: "tent",
    model: FAIR_MODELS.tent,
    x: -13.6,
    z: 105,
    yawDeg: -10,
    scale: 0.72,
    footprint: { width: 8.6, depth: 8.6 },
    heightM: 7,
    standIn: { shape: "tent", color: PALETTE.oxblood },
    light: { frontM: 5.6, radiusM: 4.4 },
  },
  {
    id: "funhouse",
    model: FAIR_MODELS.funhouse,
    x: -24.6,
    z: 104.6,
    yawDeg: -8,
    scale: 0.85,
    footprint: { width: 10.2, depth: 10.6 },
    heightM: 8.3,
    standIn: { shape: "box", color: PALETTE.navy },
    light: { frontM: 6.6, radiusM: 4.8 },
  },
  {
    id: "ticket-booth",
    model: FAIR_MODELS.ticketBooth,
    x: -34.95,
    z: 58.4,
    yawDeg: -40,
    scale: 1,
    footprint: { width: 2, depth: 1.6 },
    heightM: 3.3,
    standIn: { shape: "box", color: PALETTE.oxblood },
    light: { frontM: 1.6, radiusM: 2.6 },
  },
  {
    id: "striped-booth",
    model: FAIR_MODELS.stripedBooth,
    x: -45.8,
    z: 58.4,
    yawDeg: 40,
    scale: 1,
    footprint: { width: 1.8, depth: 1.6 },
    heightM: 3.5,
    standIn: { shape: "box", color: PALETTE.navy },
    light: { frontM: 1.6, radiusM: 2.6 },
  },
  {
    id: "stall-yellow",
    model: FAIR_MODELS.stalls.yellow,
    x: -47.4,
    z: 70.6,
    yawDeg: 60,
    scale: 1,
    footprint: { width: 3.3, depth: 3 },
    heightM: 3.2,
    standIn: { shape: "box", color: "#c99a3a" },
    light: { frontM: 2.2, radiusM: 3 },
  },
  {
    id: "stall-blue",
    model: FAIR_MODELS.stalls.blue,
    x: -46.8,
    z: 103.4,
    yawDeg: 55,
    scale: 1,
    footprint: { width: 3.3, depth: 3 },
    heightM: 3.2,
    standIn: { shape: "box", color: PALETTE.navy },
    light: { frontM: 2.2, radiusM: 3 },
  },
  {
    id: "stall-red",
    model: FAIR_MODELS.stalls.red,
    x: -33.2,
    z: 97.4,
    yawDeg: -45,
    scale: 1,
    footprint: { width: 3.3, depth: 3 },
    heightM: 3.2,
    standIn: { shape: "box", color: PALETTE.oxblood },
    light: { frontM: 2.2, radiusM: 3 },
  },
  {
    id: "cart-popcorn",
    model: FAIR_MODELS.carts.popcorn,
    x: -46.2,
    z: 97.2,
    yawDeg: 50,
    scale: 1.1,
    footprint: { width: 1.7, depth: 1.3 },
    heightM: 2.3,
    standIn: { shape: "box", color: PALETTE.oxblood },
    light: { frontM: 1.5, radiusM: 2.4 },
  },
  {
    id: "cart-hotdog",
    model: FAIR_MODELS.carts.hotdog,
    x: -46.6,
    z: 110.6,
    yawDeg: -28,
    scale: 1.1,
    footprint: { width: 1.8, depth: 2.5 },
    heightM: 2.5,
    standIn: { shape: "box", color: "#c99a3a" },
    light: { frontM: 1.8, radiusM: 2.6 },
  },
  {
    id: "cart-coffee",
    model: FAIR_MODELS.carts.coffee,
    x: -33.2,
    z: 104,
    yawDeg: 15,
    scale: 1,
    footprint: { width: 1.4, depth: 3.5 },
    heightM: 2.5,
    standIn: { shape: "box", color: PALETTE.walnut },
    light: { frontM: 2.4, radiusM: 2.6 },
  },
  {
    id: "claw",
    model: FAIR_MODELS.claw,
    // Clear of the basketball game: the whole of its name is seen from the way (stage 20B).
    x: -35.2,
    z: 107.9,
    yawDeg: -35,
    scale: 1.05,
    footprint: { width: 1.2, depth: 1.4 },
    heightM: 2.4,
    standIn: { shape: "box", color: PALETTE.oxblood },
    light: { frontM: 1.4, radiusM: 2 },
  },
  {
    id: "basketball",
    model: FAIR_MODELS.basketball,
    x: -33,
    z: 111.6,
    yawDeg: -45,
    scale: 1.1,
    footprint: { width: 2.6, depth: 1.1 },
    heightM: 2.5,
    standIn: { shape: "box", color: PALETTE.navy },
    light: { frontM: 1.4, radiusM: 2.4 },
  },
  {
    id: "balloons-gate",
    model: FAIR_MODELS.balloons,
    x: -36.2,
    z: 60.4,
    yawDeg: 0,
    scale: 1.2,
    footprint: { width: 0.8, depth: 0.8 },
    heightM: 2,
    standIn: { shape: "box", color: PALETTE.oxblood },
  },
  {
    id: "balloons-popcorn",
    model: FAIR_MODELS.balloons,
    x: -44.5,
    z: 95.4,
    yawDeg: 70,
    scale: 1.2,
    footprint: { width: 0.8, depth: 0.8 },
    heightM: 2,
    standIn: { shape: "box", color: PALETTE.oxblood },
  },
];

/** The stand-in of a tent: how many sides it has, and the share of its height its walls take. */
export const FAIR_STAND_IN_TENT = { sides: 12, wallShare: 0.4, roofColor: PALETTE.bone } as const;
