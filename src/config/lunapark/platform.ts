import { PALETTE } from "../palette";

/**
 * How the timber platforms of the fun fair look (stage 18): the ship's and the roller coaster's
 * riders climb one to their ride. Metres, sRGB hex colours.
 */
export const PLATFORM_STYLE = {
  floorM: 0.14,
  trimM: 0.18,
  postM: 0.16,
  /** A post stands about this far from the next. */
  postEveryM: 1.6,
  rail: { heightM: 0.95, barM: 0.055, everyM: 1.1 },
  colors: {
    floor: "#9b6a45",
    trim: PALETTE.oxblood,
    post: PALETTE.walnut,
    brace: PALETTE.walnut,
    rail: PALETTE.warmChrome,
  },
} as const;
