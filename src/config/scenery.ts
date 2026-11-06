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
    color: "#efd9ae",
    /** Random brightness change of each vertex colour, +-9 %. */
    jitter: 0.09,
    /** Bands of darker and lighter stone around the fountain: radius, width and brightness factor. */
    bands: [
      { radius: 7.6, width: 2.4, factor: 0.8 },
      { radius: 11.6, width: 2, factor: 1.15 },
      { radius: 15.4, width: 2.4, factor: 0.84 },
    ],
  },
  /** The land around the plaza: ring radii and colours (the first colour is the plaza rim). */
  land: {
    radii: [PLAZA.radius + 0.6, 26, 36, 60],
    colors: ["#dcc38e", "#b9b368", "#9fb856", "#97b84c"],
  },
  /** The far land: one flat quad, just below the cobbles. */
  far: { y: -0.04, color: "#97b84c", minX: -520, minZ: -520, maxZ: 130 },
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
    color: "#a8a08e",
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
  /** Index into `BOAT.palettes`: hull, sails and flag colours. */
  palette: number;
}

/** Three sailing ships on the harbour water, different in size, heading and colour. */
export const BOATS: readonly BoatSpot[] = [
  { x: 41, z: -3, yawDeg: 25, scale: 1, seed: 1, palette: 0 },
  { x: 54, z: -28, yawDeg: -70, scale: 1.35, seed: 2, palette: 1 },
  { x: 66, z: 6, yawDeg: 200, scale: 1.7, seed: 3, palette: 2 },
];

export const BOAT = {
  /** Outline of the hull seen from above (x along the boat, z across); mirrored across z. */
  outline: [
    { x: 3.4, z: 0 },
    { x: 1.8, z: 0.8 },
    { x: -1.6, z: 1.05 },
    { x: -3, z: 0.8 },
  ],
  hull: {
    height: 1,
    draft: 0.35,
    deck: "#c9a878",
    deckInset: 0.12,
    deckLift: 0.01,
    /** A lighter stripe along the top of the hull: its height and how much it is lightened. */
    stripe: { height: 0.18, lighten: 0.55 },
    /** A raised cabin aft: size, position and colours. */
    cabin: {
      length: 1.5,
      width: 1,
      height: 0.55,
      x: -1.7,
      color: "#e6d3b0",
      roof: "#8a5a36",
      roofOverhang: 0.15,
      roofThickness: 0.08,
    },
    /** Bowsprit: a thin spar out of the bow. */
    bowsprit: { radius: 0.05, length: 1.3, rise: 0.25, color: "#6b4a30", setback: 0.1 },
  },
  mast: { radius: 0.07, height: 7.2, x: 0.4, segments: 6, color: "#6b4a30" },
  boom: { length: 2.5, height: 1.2 },
  sail: {
    main: { width: 2.7, top: 4.6, bottom: 1.4 },
    top: { width: 1.7, top: 7, bottom: 4.7 },
    jib: { width: 2.2, top: 5.6, bottom: 1.2 },
  },
  /** Flag at the top of the mast: size, the baked wave and how far it hangs below the tip. */
  flag: { width: 1, height: 0.55, wave: 0.12, segments: { width: 4, height: 2 }, belowTop: 0.08 },
  /** The sail sits this far to the side of the centre line (avoids touching the mast). */
  sailOffset: 0.04,
  palettes: [
    { hull: "#2d4b7a", sail: "#f4ede0", flag: "#d62828" },
    { hull: "#8a3b2a", sail: "#f6e6c8", flag: "#f2c14e" },
    { hull: "#2f6b57", sail: "#fbf3e2", flag: "#d62828" },
  ],
} as const;

export const CASTLE = {
  position: { x: 128, z: -150 },
  island: {
    radiusBottom: 34,
    radiusTop: 21,
    bottom: SEA_LEVEL - 4,
    top: 9,
    segments: 16,
    jitter: 4,
    grassLift: 0.02,
    seed: 9,
    rock: "#a89e88",
    /** The rock is darker at the water line (the colour changes with the height). */
    rockDark: "#7a705e",
    grass: "#78a84a",
    /** Boulders at the water line: count, radius range, distance from the middle, height, seed. */
    boulders: {
      count: 10,
      radius: { min: 2.5, max: 5.5 },
      ring: { min: 26, max: 33 },
      y: -1.2,
      seed: 19,
    },
    /** A second, smaller rock terrace the keep stands on: radius, extra height, colour. */
    terrace: {
      radius: 16,
      height: 4,
      segments: 10,
      jitter: 1,
      seed: 13,
      color: "#b0a690",
      /** The grass on top of the terrace covers this share of its radius. */
      crownShare: 0.8,
    },
  },
  keep: { width: 10, depth: 10, height: 15, pyramidHeight: 2.4, color: "#e8dcc2" },
  /** The tower on top of the keep. */
  keepTower: { radius: 2.6, height: 8, roofRadius: 3.4, roofHeight: 5.5, segments: 8 },
  /** Towers (offsets from the middle of the island) with their own size. */
  towers: [
    { x: -13, z: -13, radius: 2.8, height: 16, roofRadius: 3.7, roofHeight: 5.5 },
    { x: 13, z: -13, radius: 2.5, height: 13, roofRadius: 3.3, roofHeight: 5 },
    { x: 13, z: 13, radius: 2.8, height: 17, roofRadius: 3.7, roofHeight: 6 },
    { x: -13, z: 13, radius: 2.4, height: 12, roofRadius: 3.2, roofHeight: 4.6 },
    { x: 0, z: 13, radius: 2, height: 11, roofRadius: 2.7, roofHeight: 4.2 },
  ],
  towerSegments: 8,
  wall: { halfSize: 13, height: 7, thickness: 1.5 },
  /** Battlements along the wall tops. */
  merlon: { size: 0.9, height: 0.9, spacing: 2 },
  roofColor: "#b8553a",
  towerColor: "#e0d2b4",
  /** Warm lit windows: size and how many per face of the keep and per tower. */
  window: {
    width: 0.9,
    height: 1.5,
    perKeepFace: 3,
    perTower: 1,
    glow: "#ffb347",
    inset: 0.04,
    /** Windows spread over this share of a keep face; at these shares of the wall height. */
    spanShare: 0.7,
    keepHeightShare: 0.55,
    towerHeightShare: 0.62,
  },
  /** Small trees on the grass of the island: count, distance from the middle and size. */
  trees: {
    count: 14,
    ring: { min: 15.5, max: 18.5 },
    radius: 1.6,
    height: 4,
    seed: 17,
    color: "#4a7a3a",
    jitter: 0.2,
    /** Round crowns sit at this share of the height; cones are this share of the crown radius wide. */
    crownLift: 0.6,
    coneShare: 0.8,
  },
  /** Flags on the tower tips (the cloth waves, see `FLAG_WAVE`). */
  flag: {
    width: 3,
    height: 1.8,
    poleRadius: 0.1,
    poleHeight: 4,
    poleSegments: 5,
    /** The cloth hangs this far below the tip of the pole. */
    belowTip: 0.18,
    color: "#d62828",
  },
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
      color: "#2e6a76",
      haze: 0.05,
    },
    {
      radius: 420,
      minHeight: 28,
      maxHeight: 56,
      frequency: 7,
      snowLine: 0.96,
      color: "#3b78a2",
      haze: 0.09,
    },
    {
      radius: 470,
      minHeight: 38,
      maxHeight: 70,
      frequency: 8,
      snowLine: 0.9,
      color: "#5282b4",
      haze: 0.14,
    },
    {
      radius: 520,
      minHeight: 46,
      maxHeight: 84,
      frequency: 9,
      snowLine: 0.86,
      color: "#6f98c6",
      haze: 0.2,
    },
    {
      radius: 570,
      minHeight: 52,
      maxHeight: 96,
      frequency: 10,
      snowLine: 0.84,
      color: "#8eb0d6",
      haze: 0.26,
    },
  ],
  /** The valleys at the foot of a layer fade towards this colour (greener, darker). */
  foot: { color: "#3f7a58", height: 0.45 },
  /** Snow: colour, how softly it starts, and how much flat ground holds more of it. */
  snow: { color: "#f6f2ff", soft: 0.1, slopeBias: 0.22, shade: 0.88 },
  /** Alternating bands of rock: how many over the layer height, and how much they darken. */
  strata: { bands: 8, amount: 0.07 },
  /** Spurs and gullies: vertical streaks of light and dark (noise along the arc) over the faces. */
  spurs: { frequency: 26, amount: 0.3 },
  /** Baked light: the faces turned towards the sun are brighter by this much around `ambient`. */
  light: { ambient: 1, amount: 0.2, shadowTint: "#5a6f9a", tintAmount: 0.22 },
  /** Atmospheric haze: far layers fade towards this colour; low parts of a layer are hazier. */
  haze: "#bfd6f2",
  footHaze: 0.1,
} as const;
