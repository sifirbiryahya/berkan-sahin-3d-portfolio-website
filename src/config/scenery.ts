import { COAST_X, PLAZA, SEA_LEVEL } from "./world";

/**
 * The ground, the harbour and the distant scenery (plain data for the builders in
 * `src/three/builders`). Metres, degrees, sRGB hex colours; +x east (sea), -z north (away from the
 * camera). Starting values, tuned with screenshots.
 */

export const GROUND = {
  seed: 5,
  plaza: {
    /** Rings of the cobble disc (the centre is a fan). */
    ringCount: 12,
    segments: 56,
    color: "#d9c6a3",
    /** Random brightness change of each vertex colour, +-6 %. */
    jitter: 0.06,
  },
  /** The land around the plaza: ring radii and colours (the first colour is the plaza rim). */
  land: {
    radii: [PLAZA.radius + 0.6, 26, 36, 60],
    colors: ["#cbb48f", "#9c9560", "#7f8f54", "#738a4f"],
  },
  /** The far land: one flat quad, just below the cobbles. */
  far: { y: -0.04, color: "#738a4f", minX: -520, minZ: -520, maxZ: 130 },
  /** The stone edge of the quay along `COAST_X`. */
  quay: { thickness: 1, bottom: SEA_LEVEL - 1, zMin: -250, zMax: 70, color: "#cdbf9f" },
  /** The invisible ground-picking plane covers the walkable land (not the sea). */
  pickMargin: 0,
} as const;

/** Furthest point of the near land from the plaza centre (also the size of the picking plane). */
export const LAND_RADIUS = GROUND.land.radii[GROUND.land.radii.length - 1] ?? PLAZA.radius;

/** The east edge of the cobbled land, where the quay coping starts. */
export const QUAY_INNER_X = COAST_X - GROUND.quay.thickness;

export const PIER = {
  z: 1,
  startX: COAST_X - 3,
  endX: COAST_X + 9,
  width: 2.6,
  deckThickness: 0.22,
  /** Height of the deck's top surface (the plaza is at 0). */
  deckTop: 0.06,
  pile: { spacing: 3, radius: 0.2, segments: 6, bottom: SEA_LEVEL - 1.8 },
  bollard: { radius: 0.18, height: 0.5, segments: 6, fromEnd: 0.8 },
  plank: "#b58e63",
  pileColor: "#6b4a30",
} as const;

export const LIGHTHOUSE = {
  position: { x: 38, z: -16 },
  mole: {
    radiusTop: 4.5,
    radiusBottom: 7.5,
    bottom: SEA_LEVEL - 1.7,
    top: 0.8,
    segments: 8,
    jitter: 0.5,
    seed: 3,
    color: "#8c8577",
  },
  tower: { radiusBottom: 1.7, radiusTop: 1.15, height: 9.5, segments: 10, color: "#f1ece0" },
  band: { y: 4, height: 1.4, grow: 0.03, color: "#c8452f" },
  gallery: { radius: 1.65, height: 0.25, color: "#8a7a66" },
  lantern: { radius: 0.8, height: 1.3, segments: 10 },
  cap: { radius: 1.15, height: 1.3, segments: 10, color: "#ffd9c4" },
} as const;

export interface BoatSpot {
  x: number;
  z: number;
  yawDeg: number;
  scale: number;
  seed: number;
}

/** One or two sailboats on the harbour water. */
export const BOATS: readonly BoatSpot[] = [
  { x: 48, z: 10, yawDeg: 25, scale: 1, seed: 1 },
  { x: 63, z: -6, yawDeg: -70, scale: 1.3, seed: 2 },
];

export const BOAT = {
  /** Outline of the hull seen from above (x along the boat, z across); mirrored across z. */
  outline: [
    { x: 3, z: 0 },
    { x: 1.2, z: 0.85 },
    { x: -1.8, z: 1 },
    { x: -2.8, z: 0.7 },
  ],
  hull: {
    height: 0.9,
    draft: 0.35,
    color: "#2d4b7a",
    deck: "#c9a878",
    deckInset: 0.12,
    deckLift: 0.01,
  },
  mast: { radius: 0.06, height: 6.5, x: 0.4, segments: 6, color: "#6b4a30" },
  boom: { length: 2.4, height: 1.2 },
  sail: { main: { width: 2.6, top: 5.8, bottom: 1.4 }, jib: { width: 2, top: 4.2, bottom: 1.2 } },
  sailColor: "#f4ede0",
  /** The sail sits this far to the side of the centre line (avoids touching the mast). */
  sailOffset: 0.04,
} as const;

export const CASTLE = {
  position: { x: 150, z: -130 },
  island: {
    radiusBottom: 35,
    radiusTop: 24,
    bottom: SEA_LEVEL - 4,
    top: 8,
    segments: 10,
    jitter: 2.5,
    grassLift: 0.02,
    seed: 9,
    rock: "#7e776a",
    grass: "#6f8a4a",
  },
  keep: { width: 10, depth: 10, height: 14, roofHeight: 5, color: "#e3d6bb" },
  tower: { offset: 9.5, radius: 2.3, height: 15, roofRadius: 3, roofHeight: 4.5, segments: 8 },
  wall: { height: 7, thickness: 1.4 },
  roofColor: "#b8553a",
} as const;

export const MOUNTAINS = {
  seed: 7,
  /** Angles where 0 = east (+x), 90 = north (-z), 180 = west. */
  arc: { startDeg: -15, endDeg: 195 },
  /** Segments per ridge: two triangles each (about 100 triangles per ridge). */
  segments: 50,
  bottom: -10,
  ridges: [
    { radius: 380, minHeight: 50, maxHeight: 90, color: "#5f6f84" },
    { radius: 430, minHeight: 70, maxHeight: 120, color: "#7d869a" },
    { radius: 480, minHeight: 90, maxHeight: 140, color: "#9a9aae" },
  ],
  /** Fraction of the ridge colour kept at the foot (the rest is the haze colour). */
  footBlend: 0.55,
  haze: "#d9a78a",
} as const;
