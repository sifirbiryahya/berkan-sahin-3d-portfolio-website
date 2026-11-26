/**
 * Shared colour palette (owner's rule, 2026-11-25): masculine, matte, earthy. No pink, no purple,
 * violet or lilac, no pastel "candy" or peach tones. New colours should come from here; the
 * guard test (tests/config/noPink.test.ts) scans src/config for forbidden hues.
 */
export const PALETTE = {
  charcoal: "#2b2f33",
  gunmetal: "#4a5058",
  steel: "#8a939b",
  navy: "#1f2f4a",
  forest: "#2f4a35",
  olive: "#5a5f3a",
  leather: "#6b4226",
  walnut: "#4a3222",
  brick: "#8e2b22",
  brass: "#b08d57",
  safety: "#d9661f",
  bone: "#e8e4da",
  /** Bright polished metal. */
  chrome: "#c9d0d6",
  /**
   * Chrome and steel with a warm cast, for big metal surfaces in the open (stage 15E'): the
   * metal material reflects the blue sky, and a cool grey base reads as a blue panel by day.
   */
  warmChrome: "#d9d3c5",
  warmSteel: "#a39f96",
  /** Tyres, grips and gym flooring. */
  rubberBlack: "#17191b",
  /** Deep wine red (replaces plum and burgundy-pink). */
  oxblood: "#5c1a1b",
  /** A clear, strong red for hearts, signs and blooms. */
  scarlet: "#c8302a",
  /** A warm filament-bulb glow. */
  amberBulb: "#ffbf5e",
  /** Warm white for bulbs and lettering. */
  warmWhite: "#fff1d6",
  /** Deep cobalt blue (hue below 235 degrees, never violet). */
  cobalt: "#2f5fb0",
  /** Grey-green foliage (rosemary, ornamental grass). */
  sage: "#7c9a7e",
  /** Sunflower yellow. */
  sun: "#f2c230",
} as const;

export type PaletteName = keyof typeof PALETTE;
