import { LIGHTING } from "./lighting";

/**
 * Time of day on the square (stage 11, docs/adr/0016). The scene follows the visitor's local clock
 * by default; the settings panel can pin it to a moment instead. Plain data: a list of keyframes
 * (hour of the day → palette) that the 3D layer blends between. The "evening" keyframe is the warm
 * look the square was designed in (docs/design/01), copied from `LIGHTING`.
 *
 * The light that shades the plaza keeps its direction all day (the house fronts stay lit and the
 * static shadow map is never redrawn); only its colour and strength change. The drawn sun rises and
 * sets, the moon and the stars come out at night, and the windows and lanterns glow brighter.
 */

/** One look of the square. Colours are sRGB hex strings, the rest are plain numbers. */
export interface DayPalette {
  sun: { color: string; intensity: number };
  hemisphere: { skyColor: string; groundColor: string; intensity: number };
  sky: { horizon: string; middle: string; zenith: string };
  /** The drawn sun: its height above the horizon and how strongly disc, halo and glow show (0..1). */
  skySun: {
    elevationDeg: number;
    color: string;
    haloColor: string;
    glowColor: string;
    strength: number;
  };
  /** Moon disc and stars (0..1). */
  moon: number;
  stars: number;
  fog: string;
  exposure: number;
  sea: { deep: string; shallow: string; reflect: string; horizon: string; foam: string };
  /** Multipliers of the unlit far scenery: mountains and clouds. */
  scenery: string;
  clouds: string;
  /** Brightness of the warm window and lantern glass (1 = as built). */
  glow: number;
  /** Night effects: light pools under the lanterns and fireflies (0..1). */
  night: number;
}

const EVENING: DayPalette = {
  sun: { color: LIGHTING.sun.color, intensity: LIGHTING.sun.intensity },
  hemisphere: { ...LIGHTING.hemisphere },
  sky: {
    horizon: LIGHTING.sky.horizon,
    middle: LIGHTING.sky.middle,
    zenith: LIGHTING.sky.zenith,
  },
  skySun: {
    elevationDeg: LIGHTING.sky.sun.elevationDeg,
    color: LIGHTING.sky.sun.color,
    haloColor: LIGHTING.sky.sun.haloColor,
    glowColor: LIGHTING.sky.sun.glowColor,
    strength: 1,
  },
  moon: 0,
  stars: 0,
  fog: LIGHTING.fog.color,
  exposure: LIGHTING.exposure,
  sea: {
    deep: LIGHTING.sea.deep,
    shallow: LIGHTING.sea.shallow,
    reflect: LIGHTING.sea.reflect,
    horizon: LIGHTING.sea.horizon.color,
    foam: LIGHTING.sea.foam.color,
  },
  scenery: "#ffffff",
  clouds: "#ffffff",
  glow: 1,
  night: 0,
};

const NIGHT: DayPalette = {
  sun: { color: "#9fb4ff", intensity: 1.1 },
  hemisphere: { skyColor: "#34467a", groundColor: "#262a3c", intensity: 0.85 },
  sky: { horizon: "#1f2d4f", middle: "#111d3c", zenith: "#060c22" },
  skySun: {
    elevationDeg: -12,
    color: "#ffd9b0",
    haloColor: "#ffa860",
    glowColor: "#ff9040",
    strength: 0,
  },
  moon: 1,
  stars: 1,
  fog: "#1f2d4f",
  exposure: 1.15,
  sea: {
    deep: "#041a2e",
    shallow: "#0f3b4a",
    reflect: "#1c3260",
    horizon: "#020c18",
    foam: "#9aa8c4",
  },
  scenery: "#56679a",
  clouds: "#4a5678",
  glow: 1.7,
  night: 1,
};

const DAWN: DayPalette = {
  sun: { color: "#ffc070", intensity: 2.8 },
  hemisphere: { skyColor: "#8aa0d8", groundColor: "#d9a07a", intensity: 1.25 },
  sky: { horizon: "#ffd08a", middle: "#9fb6e6", zenith: "#4f74c4" },
  skySun: {
    elevationDeg: 3,
    color: "#ffe2c0",
    haloColor: "#ffc078",
    glowColor: "#ffa860",
    strength: 1,
  },
  moon: 0.15,
  stars: 0.1,
  fog: "#e6d2b0",
  exposure: 1.2,
  sea: {
    deep: "#0d4f7a",
    shallow: "#3fa8b0",
    reflect: "#8fa6d6",
    horizon: "#0a3a62",
    foam: "#fff4e0",
  },
  scenery: "#e6d8c0",
  clouds: "#ffe0b0",
  glow: 1.15,
  night: 0.2,
};

const DAY: DayPalette = {
  sun: { color: "#fff1d6", intensity: 4.6 },
  hemisphere: { skyColor: "#8fbaf5", groundColor: "#d8c09a", intensity: 1.8 },
  sky: { horizon: "#d6ecff", middle: "#7ab8f2", zenith: "#2f78dc" },
  skySun: {
    elevationDeg: 38,
    color: "#fffaf0",
    haloColor: "#fff0c8",
    glowColor: "#ffe6b0",
    strength: 0.75,
  },
  moon: 0,
  stars: 0,
  fog: "#dcebf5",
  exposure: 1.2,
  sea: {
    deep: LIGHTING.sea.deep,
    shallow: LIGHTING.sea.shallow,
    reflect: "#7ab8f2",
    horizon: LIGHTING.sea.horizon.color,
    foam: LIGHTING.sea.foam.color,
  },
  scenery: "#ffffff",
  clouds: "#ffffff",
  glow: 0.7,
  night: 0,
};

const DUSK: DayPalette = {
  sun: { color: "#ff9a40", intensity: 2 },
  hemisphere: { skyColor: "#3f5a85", groundColor: "#a07a58", intensity: 1.05 },
  // The sun's halo and glow are added on top of the blue sky, so they carry nearly as much green as
  // red: a red-orange glow over blue reads as lilac or pink (owner rule, stage 15P). The middle band
  // leans steel teal for the same reason, so its blend with the amber horizon stays neutral.
  sky: { horizon: "#ff9a3c", middle: "#46708f", zenith: "#16294f" },
  skySun: {
    elevationDeg: 0,
    color: "#ffc870",
    haloColor: "#ffc25a",
    glowColor: "#ffb84a",
    strength: 1,
  },
  moon: 0.45,
  stars: 0.35,
  fog: "#b09a84",
  exposure: 1.15,
  sea: {
    deep: "#0a3a62",
    shallow: "#2a7a8a",
    reflect: "#4f6f98",
    horizon: "#061e3a",
    foam: "#f6e2c0",
  },
  scenery: "#a89a88",
  clouds: "#ffbe70",
  glow: 1.45,
  night: 0.7,
};

export interface DayKeyframe {
  /** Hour of the day, 0..24. */
  hour: number;
  palette: DayPalette;
}

/** Keyframes in rising hour order; 0 and 24 hold the same palette, so the day wraps smoothly. */
export const DAY_KEYFRAMES: readonly DayKeyframe[] = [
  { hour: 0, palette: NIGHT },
  { hour: 5, palette: NIGHT },
  { hour: 6.25, palette: DAWN },
  { hour: 8.5, palette: DAY },
  { hour: 15.5, palette: DAY },
  { hour: 17.5, palette: EVENING },
  { hour: 19.5, palette: DUSK },
  { hour: 21, palette: NIGHT },
  { hour: 24, palette: NIGHT },
];

export const HOURS_PER_DAY = 24;

/** The visitor's choice in the settings panel: follow the clock, or one fixed moment. */
export const TIME_OF_DAY_SETTING_VALUES = ["auto", "morning", "day", "evening", "night"] as const;
export type TimeOfDaySetting = (typeof TIME_OF_DAY_SETTING_VALUES)[number];

/** The hour each fixed choice shows. */
export const TIME_OF_DAY_PRESET_HOURS: Record<Exclude<TimeOfDaySetting, "auto">, number> = {
  morning: 7.25,
  day: 12,
  evening: 17.5,
  night: 23,
};

/** How the scene follows the clock and changes look. */
export const TIME_OF_DAY_TIMING = {
  /** The local clock is read this often while following it (seconds). */
  clockIntervalS: 30,
  /** A change of the choice blends over this long (seconds); at once under reduced motion. */
  blendS: 2.5,
} as const;

/** Where the moon stands in the sky (degrees, like the drawn sun) and how it looks. */
export const MOON = {
  azimuthDeg: 205,
  elevationDeg: 17,
  color: "#f4f1e4",
  /** Disc radius and soft edge (degrees), and a faint halo. */
  discSizeDeg: 1.6,
  discFeatherDeg: 0.5,
  haloColor: "#8ea6d8",
  haloPower: 40,
  haloStrength: 0.45,
  /** Share of the moon's colour in the glint on the sea. */
  seaGlint: 0.5,
} as const;

/** The stars of the sky shader: cells per radian, the share of cells with a star, size, height. */
export const STARS = {
  density: 150,
  threshold: 0.985,
  size: 0.18,
  /** Stars fade in above this sine of the elevation (none at the horizon haze). */
  fadeFrom: 0.03,
  fadeTo: 0.2,
  brightness: 1.1,
} as const;

/**
 * Night effects (they fade in with the palette's `night`): a warm pool of light on the ground under
 * every lantern (an additive decal, no real light: the scene keeps its two lights) and fireflies
 * drifting round the hedge and the frame trees. Both are skipped entirely while `night` is 0.
 */
export const NIGHT_LIGHTS = {
  pool: { radius: 2.4, color: "#ffb04a", strength: 0.5, lift: 0.025 },
  fireflies: {
    /** Fireflies on the medium and high tiers, and on the low tier. */
    count: 48,
    lowCount: 20,
    seed: 97,
    color: "#e9ff9a",
    /** Point size in pixels at 10 m, and the distance it is scaled from. */
    sizePx: 7,
    sizeDistanceM: 10,
    /** Never larger than this on the screen (CSS pixels), however close. */
    maxSizePx: 12,
    height: { min: 0.4, max: 1.9 },
    /** How far from its plant a firefly hovers, and how far it drifts (metres). */
    spreadM: 1.6,
    driftM: 0.45,
    /** Drift and blink speeds (radians per second). */
    driftSpeed: 0.55,
    blinkSpeed: 1.7,
  },
} as const;
