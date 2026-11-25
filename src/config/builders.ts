import type { HouseId } from "./routes";

/**
 * Dimensions, colours and variants for the procedural builders in `src/three/builders` (plain data,
 * no three types). Metres and degrees; colours are sRGB hex strings. The values are a blockout
 * starting point, tuned against docs/design/01-homepage-meydan.jpg with screenshots.
 */

/**
 * Colour multiplier of each textured material, applied on top of the vertex colours (the textures
 * are dark or grey; the warm sunset needs them lifted, and a plain vertex colour cannot exceed 1).
 */
export const MATERIAL_GAIN = {
  paving: 3.3,
  roof: 1.15,
  rock: 1.9,
  plaster: 1,
  planks: 1.8,
  stone: 1.7,
  timber: 1.8,
} as const;

/** Roughness of the untextured materials. */
export const FLAT_ROUGHNESS = 0.9;
/** The roses' leaves have a slight sheen. */
export const FOLIAGE_ROUGHNESS = 0.75;
/** Rose petals are satin: smoother than leaves, so a red reads red rather than brown. */
export const PETAL_ROUGHNESS = 0.55;

/**
 * The gym's brushed steel and chrome (docs/adr/0022 addendum): vertex colours give the tone, the
 * environment light gives the shine, so chrome and steel merge into one mesh. The mirror panel is a
 * satin steel panel (no real-time mirror pass): a polished metal reflected the bright sky so strongly
 * that it read as a blue sign by day (stage 15E'), so it is rough and only a little metallic, in a
 * warm grey tone that the blue sky light turns into dark steel.
 */
export const METAL = { roughness: 0.32, metalness: 0.9 } as const;
export const MIRROR = { roughness: 0.7, metalness: 0.15 } as const;

/** Brightness range of the glowing window panes (a random value in this range per pane). */
export const GLASS_BRIGHTNESS = { min: 0.7, max: 1 } as const;

export type RoofKind = "gable" | "hip";
/** Direction of the ridge: "z" = front gable (the gable faces the plaza), "x" = side gable. */
export type RoofAxis = "x" | "z";

export interface HousePalette {
  plaster: string;
  timber: string;
  roof: string;
  shutter: string;
  stone: string;
  door: string;
  flag: string;
}

export interface HouseVariant {
  floors: 1 | 2;
  roof: RoofKind;
  roofAxis: RoofAxis;
  /** Upper floor overhangs the front (needs two floors). */
  jetty: boolean;
  chimney: "left" | "right" | null;
  flag: boolean;
  /** A lantern hanging next to the door, merged into the house meshes. */
  harbourLantern: boolean;
  /** Lanterns hanging from the two front corners. */
  cornerLanterns: boolean;
  /** Ivy columns climbing the walls (0 = none): the front corners first, then the sides. */
  ivyColumns: number;
  /** Flower boxes under the windows of the front wall. */
  windowBoxes: boolean;
  palette: HousePalette;
  seed: number;
}

/** Character of each house (the footprint comes from `HOUSE_PLACEMENTS` in world.ts). */
export const HOUSE_VARIANTS: Record<HouseId, HouseVariant> = {
  cv: {
    floors: 2,
    roof: "gable",
    roofAxis: "z",
    jetty: true,
    chimney: "right",
    flag: false,
    harbourLantern: true,
    cornerLanterns: true,
    ivyColumns: 4,
    windowBoxes: true,
    palette: {
      plaster: "#ecd9b4",
      timber: "#6b4a30",
      roof: "#ffe9d6",
      shutter: "#4f7a55",
      stone: "#e6dcc8",
      door: "#8a5a36",
      flag: "#d62828",
    },
    seed: 11,
  },
  about: {
    floors: 2,
    roof: "hip",
    roofAxis: "x",
    jetty: true,
    chimney: "left",
    flag: true,
    harbourLantern: true,
    cornerLanterns: true,
    ivyColumns: 3,
    windowBoxes: true,
    palette: {
      plaster: "#f0e0c2",
      timber: "#5e3f28",
      roof: "#ffd9c4",
      shutter: "#9b3d2c",
      stone: "#eae0cc",
      door: "#7a4a2a",
      flag: "#d62828",
    },
    seed: 23,
  },
  posts: {
    floors: 2,
    roof: "gable",
    roofAxis: "z",
    jetty: false,
    chimney: null,
    flag: false,
    harbourLantern: true,
    cornerLanterns: true,
    ivyColumns: 4,
    windowBoxes: true,
    palette: {
      plaster: "#e6d3b0",
      timber: "#5a3d2a",
      roof: "#fff0e0",
      shutter: "#1f9fa0",
      stone: "#e2d8c4",
      door: "#2b7f80",
      flag: "#d62828",
    },
    seed: 37,
  },
  contact: {
    floors: 1,
    roof: "gable",
    roofAxis: "x",
    jetty: false,
    chimney: "left",
    flag: false,
    harbourLantern: true,
    cornerLanterns: true,
    ivyColumns: 4,
    windowBoxes: true,
    palette: {
      plaster: "#f2dcb8",
      timber: "#68452c",
      roof: "#f2c9b0",
      shutter: "#5d7fa3",
      stone: "#e8dec9",
      door: "#6b4a30",
      flag: "#d62828",
    },
    seed: 41,
  },
};

/** Shared dimensions of the half-timbered houses. */
export const HOUSE = {
  storeyHeight: 2.8,
  plinth: { height: 0.4, overhang: 0.1 },
  /** Upper floor overhang at the front, carried by short brackets. */
  jetty: { overhang: 0.35, bracketWidth: 0.18, bracketHeight: 0.3, bracketSpacing: 1.8 },
  roof: {
    pitchDeg: 38,
    thickness: 0.18,
    eaveOverhang: 0.5,
    gableOverhang: 0.35,
    /** Roof surfaces float this far above the wall tops (avoids coplanar faces). */
    lift: 0.04,
    ridgeWidth: 0.3,
    ridgeHeight: 0.2,
    ridgeColor: "#a85a3c",
    /** Hip roof: height of the fascia hanging below the eaves. */
    hipSkirt: 0.2,
  },
  timber: {
    beamWidth: 0.14,
    beamDepth: 0.12,
    railHeight: 0.2,
    studSpacing: 1.6,
  },
  window: {
    width: 0.9,
    height: 1.2,
    /** Height of the pane's lower edge above the storey floor. */
    sillHeight: 1,
    frameWidth: 0.08,
    frameDepth: 0.1,
    mullionWidth: 0.04,
    mullionDepth: 0.05,
    sill: { height: 0.1, depth: 0.18, overhang: 0.1 },
    shutterWidth: 0.45,
    shutterDepth: 0.05,
    /** The glass sits this far in front of the wall; the frame stands proud, so it looks recessed. */
    glassInset: 0.02,
    /** Target distance between neighbouring windows along a wall. */
    spacing: 2.2,
  },
  /** The small window in a gable triangle. */
  gableWindow: { width: 0.7, height: 0.9, bottomFraction: 0.12, maxTopFraction: 0.8, minRise: 1.6 },
  door: {
    width: 1.5,
    height: 2.4,
    thickness: 0.12,
    postWidth: 0.25,
    postDepth: 0.4,
    lintelHeight: 0.3,
    lintelOverhang: 0.12,
    step: { height: 0.18, depth: 0.55, extraWidth: 0.4 },
    /**
     * The warm light behind the leaf: a glowing quad on the wall, hidden while the door is shut and
     * revealed as it swings open (the wall has no opening, so this is the room's light).
     */
    glow: {
      brightness: 1,
      inset: 0.03,
      /**
       * The light is not flat: brightest low and in the middle (the floor of the room), falling off
       * towards the frame to this fraction of its brightness, so the doorway reads as a lit room
       * with depth and not as one orange panel. The quad is cut into a few cells to carry it.
       */
      edgeBrightness: 0.3,
      focusHeightFraction: 0.3,
      falloffPower: 1.4,
      columns: 4,
      rows: 6,
    },
  },
  chimney: { width: 0.9, capOverhang: 0.1, capHeight: 0.2, aboveRidge: 0.6, embed: 0.3 },
  flag: {
    poleRadius: 0.05,
    poleSegments: 6,
    poleHeight: 2.4,
    clothWidth: 1.4,
    clothHeight: 0.9,
    clothBelowTop: 0.1,
    waveAmplitude: 0.12,
    clothSegments: { width: 4, height: 2 },
  },
  /** The lantern hanging beside the door of the "posts" house. */
  wallLantern: {
    lateral: 1.18,
    height: 2.05,
    armLength: 0.45,
    armSize: 0.06,
    /** Corner lanterns hang this high and this far in from the corner. */
    cornerHeight: 2.3,
    cornerInset: 0.3,
  },
  /** The house label floats this far above the roof. */
  labelClearance: 1.2,
} as const;

/** Colours that are not part of a house palette. */
export const BUILDER_COLORS = {
  glow: "#ffb347",
  water: "#58b9c2",
  white: "#f4ede0",
  /** Foliage gradient, from the trunk side to the tips. */
  foliageDark: "#3f6a34",
  foliageLight: "#8cb853",
  cypress: "#2f5a35",
  cypressLight: "#4b7a47",
  pine: "#2b5a3c",
  grass: "#5f9034",
  grassTip: "#bcd964",
  pineLight: "#4f8a52",
  trunk: "#6b4a30",
  fence: "#9a7a52",
  /** Tint of the terracotta pots (the roof texture is already terracotta). */
  terracotta: "#c2a088",
  lanternMetal: "#3b2f27",
} as const;

export const FOUNTAIN_BUILD = {
  segments: 20,
  /** A low step around the basin. */
  step: { extraRadius: 0.45, height: 0.3 },
  wallThickness: 0.35,
  /** The inner floor of the basin above the ground. */
  floorHeight: 0.15,
  /** The water surface lies this far below the rim. */
  waterDepth: 0.22,
  column: { radius: 0.42, flareHeight: 0.3 },
  bowl: { radius: 1.25, y: 2, height: 0.38, wallThickness: 0.14 },
  upperColumn: { radius: 0.18, finialRadius: 0.32, finialHeight: 0.3 },
  stone: "#e5d9c0",
  stoneDark: "#cbbd9f",
  /**
   * Where the water and the column meet the baked basin model (`fountain-basin`, scaled 2.85 so its
   * outer radius equals the old stepped basin's): the floor inside the rim, the radius the water
   * fills (a little inside the model's inner wall) and the water surface under the rim. The
   * model's own sizes are checked against these in createFountain.test.ts.
   */
  basinModel: { floorHeight: 0.4, waterRadius: 1.9, waterY: 0.62 },
} as const;

/**
 * Baked ambient occlusion (vertex colours multiplied by 1 - strength near a crease; radius in
 * metres). `sliceSteps` are shares of a radius where the wall faces are cut, so the falloff has
 * vertices to live on instead of one gradient across a whole storey.
 */
export const AO = {
  house: {
    /** Walls and plinth darken towards the ground. */
    foot: { radius: 1.3, strength: 0.4 },
    /** The wall just under the eaves of the roof. */
    eave: { radius: 0.9, strength: 0.34 },
    /** The ground floor wall under the overhanging upper floor. */
    jetty: { radius: 0.9, strength: 0.42 },
    sliceSteps: [0.33, 0.66],
    /** A vertex counts as the wall of a given side when its normal points that way this much. */
    sideNormal: 0.5,
    /** Tolerance when deciding that a vertex sits on a plane (metres). */
    epsilon: 0.01,
  },
  ground: {
    /** Around the footprint of a house (the plinth edge). */
    house: { radius: 2.6, strength: 0.48 },
    /** Around the stepped basin of the fountain. */
    fountain: { radius: 2.4, strength: 0.4 },
    /** Around the trunk of a tree. */
    tree: { radius: 2, strength: 0.34, trunkRadius: 0.5 },
  },
} as const;
