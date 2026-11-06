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
    ringCount: 18,
    segments: 90,
    color: "#e8dcc4",
    /** Random brightness change of each vertex colour, +-6 %. */
    jitter: 0.06,
  },
  /** The land around the plaza: ring radii and colours (the first colour is the plaza rim). */
  land: {
    radii: [PLAZA.radius + 0.6, 26, 36, 60],
    colors: ["#d8c298", "#b3a766", "#95aa5c", "#8aa658"],
  },
  /** The far land: one flat quad, just below the cobbles. */
  far: { y: -0.04, color: "#8aa658", minX: -520, minZ: -520, maxZ: 130 },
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
  { x: 41, z: -3, yawDeg: 25, scale: 1, seed: 1 },
  { x: 52, z: -26, yawDeg: -70, scale: 1.3, seed: 2 },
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

/** Radius of a cone-shaped rock (lighthouse mole, castle island) at the water line, minus its jitter. */
function waterLineRadius(shape: {
  radiusBottom: number;
  radiusTop: number;
  bottom: number;
  top: number;
  jitter: number;
}): number {
  const t = (SEA_LEVEL - shape.bottom) / (shape.top - shape.bottom);
  return shape.radiusBottom + (shape.radiusTop - shape.radiusBottom) * t - shape.jitter;
}

/** Rocks standing in the sea that get a ring of surf foam (the quay's foam runs along COAST_X). */
export const FOAM_SPOTS: readonly { x: number; z: number; radius: number }[] = [
  { ...LIGHTHOUSE.position, radius: waterLineRadius(LIGHTHOUSE.mole) },
  { ...CASTLE.position, radius: waterLineRadius(CASTLE.island) },
];

/**
 * The far mountains: five hazy layers on an arc around the world (a seeded fractal ridgeline per
 * layer, one merged unlit mesh). Near layers are low and dark, far layers high, pale and snowy.
 * Heights in metres, angles in degrees (0 = east, 90 = north), colours as sRGB hex strings.
 */
export const MOUNTAINS = {
  seed: 7,
  arc: { startDeg: -15, endDeg: 195 },
  /** Columns along the arc: every cell is two triangles per row. */
  columns: 80,
  bottom: -10,
  /** Row heights as shares of the way from the foot to the ridge (the first is 0, the last 1). */
  rows: [0, 0.4, 0.68, 0.86, 1],
  /** Random push of the inner vertices: sideways in metres, up/down as a share of the height. */
  crag: { radial: 30, tangential: 12, vertical: 0.1 },
  /** Fractal noise of the ridgelines: octaves, amplitude falloff and the contrast window. */
  noise: { octaves: 5, persistence: 0.52, ridge: 0.6, low: 0.25, high: 0.8, sharpness: 1.3 },
  ridges: [
    {
      radius: 370,
      minHeight: 20,
      maxHeight: 42,
      frequency: 6,
      snowLine: 2,
      color: "#2a5c86",
      haze: 0.08,
    },
    {
      radius: 420,
      minHeight: 28,
      maxHeight: 56,
      frequency: 7,
      snowLine: 0.96,
      color: "#3a6ea0",
      haze: 0.14,
    },
    {
      radius: 470,
      minHeight: 38,
      maxHeight: 70,
      frequency: 8,
      snowLine: 0.9,
      color: "#5282b4",
      haze: 0.2,
    },
    {
      radius: 520,
      minHeight: 46,
      maxHeight: 84,
      frequency: 9,
      snowLine: 0.86,
      color: "#6f98c6",
      haze: 0.28,
    },
    {
      radius: 570,
      minHeight: 52,
      maxHeight: 96,
      frequency: 10,
      snowLine: 0.84,
      color: "#8eb0d6",
      haze: 0.36,
    },
  ],
  /** The valleys at the foot of a layer fade towards this colour (greener, darker). */
  foot: { color: "#3c6a6a", height: 0.4 },
  /** Snow: colour, how softly it starts, and how much flat ground holds more of it. */
  snow: { color: "#f6f2ff", soft: 0.1, slopeBias: 0.22, shade: 0.88 },
  /** Alternating bands of rock: how many over the layer height, and how much they darken. */
  strata: { bands: 8, amount: 0.07 },
  /** Spurs and gullies: vertical streaks of light and dark (noise along the arc) over the faces. */
  spurs: { frequency: 26, amount: 0.3 },
  /** Baked light: the faces turned towards the sun are brighter by this much around `ambient`. */
  light: { ambient: 1, amount: 0.2, shadowTint: "#5a6f9a", tintAmount: 0.22 },
  /** Atmospheric haze: far layers fade towards this colour; low parts of a layer are hazier. */
  haze: "#cfdcef",
  footHaze: 0.14,
} as const;
