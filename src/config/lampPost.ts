/**
 * The lamp post of the park and the garden: a square steel post on a stone foot, a head of warm
 * glass that shines at night, and a pointed cap. Where the posts stand is each district's own data
 * (`PARK_LAMPS`, `GARDEN_LAMPS`). Plain data; metres, sRGB hex colours.
 */
export const LAMP_POST = {
  post: { size: 0.14, height: 3.2, color: "#3b4252" },
  base: { size: 0.34, height: 0.25, color: "#6e6a62" },
  head: { size: 0.46, height: 0.5, color: "#e3c47a" },
  cap: { radius: 0.4, height: 0.3, segments: 4, color: "#3b4252" },
  /** Radius of the base as a navigation obstacle. */
  solidRadius: 0.3,
} as const;
