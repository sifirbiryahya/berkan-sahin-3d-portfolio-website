import { degToRad } from "@/lib/geometry";

import { PALETTE } from "./palette";
import { COAST_X, PLAZA, PLAZA_SCALE, SEA_LEVEL } from "./world";

/**
 * The ground, the harbour and the distant scenery (plain data for the builders in
 * `src/three/builders`). Metres, degrees, sRGB hex colours; +x east (sea), -z north (away from the
 * camera). Starting values, tuned with screenshots.
 */

/**
 * South of the "İletişim" house the quay ends and the shore turns into a sand beach (stage 12A,
 * docs/adr/0019). The coast stays the straight line `COAST_X`.
 */
const BEACH_START_Z = 34;

export const GROUND = {
  seed: 5,
  plaza: {
    /** Rings of the cobble disc (the centre is a fan): about one every 1.1 m, whatever the radius. */
    ringCount: Math.round(18 * PLAZA_SCALE),
    segments: 90,
    color: "#efd9ae",
    /** Random brightness change of each vertex colour, +-9 %. */
    jitter: 0.09,
    /** Bands of darker and lighter stone around the fountain: radius, width and brightness factor. */
    bands: [
      { radius: 7.6 * PLAZA_SCALE, width: 2.4, factor: 0.8 },
      { radius: 11.6 * PLAZA_SCALE, width: 2, factor: 1.15 },
      { radius: 15.4 * PLAZA_SCALE, width: 2.4, factor: 0.84 },
    ],
    /**
     * Cobble inlay laid on the disc (same paving texture, tinted stones): a ring of alternating
     * stones round the fountain and a lighter path of rows from each door to the fountain.
     */
    inlay: {
      /** Height over the disc of the ring and of the paths (the paths lie over the ring). */
      ringLift: 0.012,
      pathLift: 0.02,
      /** Seed of the per-stone brightness. */
      seed: 31,
      /** Stone size: along the row and across it, and the +-share it varies by. */
      stone: { length: 0.9, width: 0.55, jitter: 0.12, gap: 0.04 },
      /** One list of stone colours per row (a border of terracotta round a cream centre). */
      rings: [
        {
          radius: 9.2 * PLAZA_SCALE,
          rows: [["#f7ebcf"], ["#c68a5e", "#bb7e52"], ["#c68a5e", "#bb7e52"], ["#f7ebcf"]],
        },
        { radius: 14.6 * PLAZA_SCALE, rows: [["#f7ebcf"], ["#c68a5e", "#bb7e52"], ["#f7ebcf"]] },
      ],
      path: {
        rows: [["#c68a5e"], ["#f6e9c9", "#ecdcb4"], ["#f6e9c9", "#ecdcb4"], ["#c68a5e"]],
        /** The path starts this far in front of the door approach point (towards the door). */
        extend: 1.4,
      },
    },
  },
  /** The land around the plaza: ring radii and colours (the first colour is the plaza rim). */
  land: {
    radii: [PLAZA.radius + 0.6, PLAZA.radius + 6, PLAZA.radius + 16, PLAZA.radius + 40],
    colors: ["#dcc38e", "#b9b368", "#9fb856", "#97b84c"],
  },
  /** The far land: one flat quad, just below the cobbles. It reaches z 175: the south strip of the fun fair (z 100 to 124) and the camera behind its arrival need ground below the screen. */
  far: { y: -0.04, color: "#97b84c", minX: -520, minZ: -520, maxZ: 175 },
  /** The stone edge of the quay along `COAST_X`; south of `BEACH_START_Z` the shore is sand. */
  quay: { thickness: 1, bottom: SEA_LEVEL - 1, zMin: -250, zMax: BEACH_START_Z, color: "#cdbf9f" },
  /** The invisible ground-picking plane covers the walkable land (not the sea). */
  pickMargin: 0,
} as const;

/**
 * The sand beach along the coast south of the quay: a flat strip of sand over the lawn out to the
 * coast, then a slope that runs under the water (the sea's own shore foam lies along `COAST_X`).
 */
export const BEACH = {
  startZ: BEACH_START_Z,
  endZ: GROUND.far.maxZ,
  /** The sand starts this far inland of the coast. */
  widthM: 16,
  /** It lies this far above the lawn (so it never flickers with it). */
  lift: 0.008,
  /** Under the water: the slope runs this far out from the coast, down to this depth below the sand. */
  slope: { runM: 8, depthM: 1.8 },
  color: "#dfc28c",
  /** The sand is darker and greyer where it is wet (from the coast down the slope). */
  wetColor: "#b39668",
  /** Its inland edge fades into the lawn: the last share of the strip is blended towards this. */
  edgeColor: "#b4b26c",
  edgeShare: 0.3,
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
  /** On a mole in the harbour, this far out from the quay. */
  position: { x: COAST_X + 14, z: -16 },
  mole: {
    radiusTop: 4.5,
    radiusBottom: 7.5,
    bottom: SEA_LEVEL - 1.7,
    top: 0.8,
    segments: 11,
    rings: 4,
    /** Radial bumps as a share of the radius (at the foot, at the top), ledge steps and ring height jitter. */
    relief: { bottom: 0.14, top: 0.08 },
    ledge: 0.04,
    vertical: 0.12,
    seed: 3,
    color: "#e4dac2",
    colorDark: "#b4aa90",
  },
  /** Rocks standing round the mole: direction (degrees, 0 = east, 90 = south), distance, radius. */
  rocks: [
    { angleDeg: 120, distance: 8.6, radius: 1.9 },
    { angleDeg: 175, distance: 9.4, radius: 2.4 },
    { angleDeg: 215, distance: 8.4, radius: 1.6 },
    { angleDeg: 60, distance: 9.2, radius: 1.5 },
    { angleDeg: 300, distance: 8.8, radius: 1.7 },
  ],
  tower: { radiusBottom: 1.7, radiusTop: 1.15, height: 9.5, segments: 10, color: "#f1ece0" },
  band: { y: 4, height: 1.4, grow: 0.03, color: "#c8452f" },
  gallery: { radius: 1.65, height: 0.25, color: "#8a7a66" },
  lantern: { radius: 0.8, height: 1.3, segments: 10 },
  cap: { radius: 1.15, height: 1.3, segments: 10, color: PALETTE.brick },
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

/** Three sailing ships on the harbour water (x measured out from the quay), different in size, heading and colour. */
export const BOATS: readonly BoatSpot[] = [
  { x: COAST_X + 17, z: -3, yawDeg: 25, scale: 1, seed: 1, palette: 0 },
  { x: COAST_X + 30, z: -28, yawDeg: -70, scale: 1.35, seed: 2, palette: 1 },
  { x: COAST_X + 42, z: 6, yawDeg: 200, scale: 1.7, seed: 3, palette: 2 },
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
    segments: 22,
    rings: 6,
    /** Radial bumps as a share of the radius (at the foot, at the top), ledge steps and ring height jitter. */
    relief: { bottom: 0.1, top: 0.12 },
    ledge: 0.03,
    vertical: 0.1,
    /** The meadow on top is this much narrower than the top ring (the relief must stay under it). */
    jitter: 4,
    grassLift: 0.02,
    seed: 9,
    rock: "#e0d6bd",
    /** The rock is darker at the water line (the colour changes with the height). */
    rockDark: "#b0a68c",
    grass: "#78a84a",
    /** Boulders at the foot, most of them on the side facing the camera. */
    boulders: [
      { angleDeg: 105, distance: 31, radius: 4.6 },
      { angleDeg: 135, distance: 33, radius: 3.4 },
      { angleDeg: 160, distance: 31, radius: 5.2 },
      { angleDeg: 190, distance: 33, radius: 3.8 },
      { angleDeg: 220, distance: 31, radius: 4.4 },
      { angleDeg: 75, distance: 32, radius: 3.6 },
      { angleDeg: 40, distance: 33, radius: 4.2 },
      { angleDeg: 255, distance: 33, radius: 3.2 },
    ],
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
  /**
   * The castle built from the baked Castle Kit pieces (docs/adr/0021), which are one metre wide
   * blocks: the keep and the towers are stacks of a base, a mid piece and a roof, the walls a row of
   * tiles.
   */
  model: {
    /** Scale of the keep's stack (its footprint is this many metres wide). */
    keepScale: 7.5,
    /** A tower's footprint as a share of its cylinder's diameter in `towers`. */
    towerWidthShare: 0.95,
    /** Scale of a wall tile (its length, and 0.5 of it the thickness); the run is divided into whole tiles. */
    wallScale: 4.33,
    /** Scale of the small trees on the island (the far-tree models are about 5.5 m tall). */
    treeScale: 0.75,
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

/** What the rock-mass builder (`parts/rockMass.ts`) needs: a tapering mass with bumpy rings. */
interface RockMassShape {
  radiusBottom: number;
  radiusTop: number;
  bottom: number;
  top: number;
  relief: { bottom: number; top: number };
  ledge: number;
}

/**
 * Mean radius of the rock mass at the water line, where the surf foam ring starts. The rock is
 * wider than this in some places (the foam hides under it) and narrower in others (the foam fills
 * the gap), so the white water always hugs the rock; `relief` and `ledge` keep the swing small
 * enough for the foam band to show beyond the widest part.
 */
export function rockFoamRadius(shape: RockMassShape): number {
  const t = (SEA_LEVEL - shape.bottom) / (shape.top - shape.bottom);
  const base = shape.radiusBottom + (shape.radiusTop - shape.radiusBottom) * t;
  const relief = shape.relief.bottom + (shape.relief.top - shape.relief.bottom) * t;
  return base * (1 - (relief + shape.ledge) / 2);
}

/** Rock styling shared by the mole, the island and the boulders. */
export const ROCK = {
  /** The rock texture is dark: the vertex colours are lifted by this factor (they may pass 1). */
  gain: 1.35,
  /** The stone near the water is wet: darker and greener, up to this height above the sea. */
  wet: { height: 1.0, color: "#6a7a62", amount: 0.4 },
  /** Brightness variation per face (share) and how much faces turned up are lighter (per normal.y). */
  tone: 0.2,
  slope: 0.3,
  /** A boulder: icosphere detail, vertex jitter (share of the radius), height squash and how high it sits. */
  boulder: { detail: 1, jitter: 0.3, squash: 0.75, lift: 0.3, foamShare: 0.85 },
  /** Surf reach around a rock as a multiple of the quay's (small far rocks need a wide band to read). */
  reach: { mass: 2.4, boulder: 1.8 },
  /** The foam ring starts this many metres inside the mean radius (so the rock never floats above it). */
  foamInset: 0.4,
} as const;

/** A boulder's waterline circle (for the surf foam). */
function boulderSpot(
  centre: { x: number; z: number },
  rock: { angleDeg: number; distance: number; radius: number },
): FoamSpot {
  const angle = degToRad(rock.angleDeg);
  return {
    x: centre.x + Math.cos(angle) * rock.distance,
    z: centre.z + Math.sin(angle) * rock.distance,
    radius: rock.radius * ROCK.boulder.foamShare,
    reach: ROCK.reach.boulder,
  };
}

/** A rock in the sea with a ring of surf: its centre, the radius where the foam starts and how wide the band is (x quay). */
export interface FoamSpot {
  x: number;
  z: number;
  radius: number;
  reach: number;
}

/** Rocks standing in the sea that get a ring of surf foam (the quay's foam runs along COAST_X). */
export const FOAM_SPOTS: readonly FoamSpot[] = [
  {
    ...LIGHTHOUSE.position,
    radius: rockFoamRadius(LIGHTHOUSE.mole) - ROCK.foamInset,
    reach: ROCK.reach.mass,
  },
  {
    ...CASTLE.position,
    radius: rockFoamRadius(CASTLE.island) - ROCK.foamInset,
    reach: ROCK.reach.mass,
  },
  ...LIGHTHOUSE.rocks.map((rock) => boulderSpot(LIGHTHOUSE.position, rock)),
  ...CASTLE.island.boulders.map((rock) => boulderSpot(CASTLE.position, rock)),
];

/**
 * The far mountains: seven hazy layers on an arc around the world (a seeded fractal ridgeline per
 * layer, one merged unlit mesh). Near layers are low and dark, far layers high, pale and snowy.
 * Heights in metres, angles in degrees (0 = east, 90 = north), colours as sRGB hex strings.
 */
export const MOUNTAINS = {
  seed: 7,
  arc: { startDeg: -15, endDeg: 195 },
  /** Columns along the arc: every cell is two triangles per row. */
  columns: 160,
  bottom: -10,
  /** Row heights as shares of the way from the foot to the ridge (the first is 0, the last 1). */
  rows: [0, 0.22, 0.4, 0.55, 0.68, 0.78, 0.86, 0.93, 1],
  /** The low tier's grid: the same ridges, half the triangles (a phone's budget, stage 18). */
  low: { columns: 128, rows: [0, 0.4, 0.66, 0.84, 0.93, 1] },
  /** Random push of the inner vertices: sideways in metres, up/down as a share of the height. */
  crag: { radial: 20, tangential: 5, vertical: 0.035 },
  /** Fractal noise of the ridgelines: octaves, amplitude falloff and the contrast window. */
  noise: { octaves: 5, persistence: 0.52, ridge: 0.6, low: 0.25, high: 0.8, sharpness: 1.3 },
  ridges: [
    {
      radius: 350,
      minHeight: 14,
      maxHeight: 30,
      frequency: 5,
      snowLine: 2,
      color: "#3f7f98",
      haze: 0.08,
    },
    {
      radius: 380,
      minHeight: 22,
      maxHeight: 44,
      frequency: 6.5,
      snowLine: 2,
      color: "#4585a8",
      haze: 0.1,
    },
    {
      radius: 410,
      minHeight: 30,
      maxHeight: 56,
      frequency: 7,
      snowLine: 0.97,
      color: "#4c86b4",
      haze: 0.13,
    },
    {
      radius: 440,
      minHeight: 36,
      maxHeight: 64,
      frequency: 8,
      snowLine: 0.93,
      color: "#5a8ebc",
      haze: 0.17,
    },
    {
      radius: 470,
      minHeight: 40,
      maxHeight: 74,
      frequency: 8.5,
      snowLine: 0.9,
      color: "#6893c0",
      haze: 0.21,
    },
    {
      radius: 520,
      minHeight: 46,
      maxHeight: 86,
      frequency: 9,
      snowLine: 0.86,
      color: "#7ba0cb",
      haze: 0.26,
    },
    {
      radius: 570,
      minHeight: 52,
      maxHeight: 98,
      frequency: 10,
      snowLine: 0.84,
      color: "#93b3d8",
      haze: 0.32,
    },
  ],
  /** The valleys at the foot of a layer fade towards this colour (greener, darker). */
  foot: { color: "#6a9a9c", height: 0.4 },
  /** Snow: colour, how softly it starts, and how much flat ground holds more of it. */
  snow: { color: "#f6f4ee", soft: 0.1, slopeBias: 0.22, shade: 0.88 },
  /** Alternating bands of rock: how many over the layer height, and how much they darken. */
  strata: { bands: 8, amount: 0.07 },
  /** Spurs and gullies: vertical streaks of light and dark (noise along the arc) over the faces. */
  spurs: { frequency: 26, amount: 0.3 },
  /** Baked light: the faces turned towards the sun are brighter by this much around `ambient`. */
  light: { ambient: 1, amount: 0.2, shadowTint: "#5a6f9a", tintAmount: 0.22 },
  /** Atmospheric haze: far layers fade towards this colour; low parts of a layer are hazier. */
  haze: "#c9d9ef",
  footHaze: 0.45,
} as const;
