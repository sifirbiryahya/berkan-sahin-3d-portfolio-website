/**
 * The clouds of the sky (plain data for `src/three/builders/cloudLayout.ts` and `createClouds.ts`).
 * Clouds are flattened clusters of jittered icospheres on a ring far behind the mountains: warm
 * peach underneath, bright white on top, one draw call. Angles in degrees (0 = east, 90 = north,
 * like `MOUNTAINS.arc`), distances in metres, colours as sRGB hex strings.
 */
export const CLOUDS = {
  seed: 21,
  /** The ring clouds stand on: the same arc as the mountains, so they sit over the far scenery. */
  arc: { startDeg: -10, endDeg: 190 },
  /**
   * Share of the clouds gathered around the sun (within `sunSpreadDeg` of its azimuth); the others
   * are spread over the whole arc. The sun azimuth comes from `LIGHTING.sky.sun`.
   */
  sunShare: 0.75,
  sunSpreadDeg: 18,
  /** Clouds keep this many degrees of azimuth clear of the sun, so the disc and its halo show. */
  sunGapDeg: 5,
  /** Distance from the plaza centre. Behind the furthest mountain ridge. */
  radius: { min: 480, max: 570 },
  /** How high the middle of a cloud stands in the sky, as an angle above the horizon. */
  elevationDeg: { min: 3, max: 15 },
  /** Width of a cluster, in metres. */
  width: { min: 90, max: 190 },
  /** Puffs (icospheres) per cluster. */
  puffs: { min: 4, max: 6 },
  /** Radius of the biggest puff as a share of the cluster width; the puffs shrink towards the ends. */
  puffRadius: 0.24,
  /** The smallest puff keeps this share of the biggest one's radius. */
  puffMinShare: 0.45,
  /** Vertical squash of the puffs (clouds are wider than they are high). */
  flatten: 0.6,
  /** A puff sits this share of its radius above the flat cloud bottom. */
  puffLift: 0.3,
  /** Random push of the puff vertices as a share of the puff radius (softly lumpy). */
  jitter: 0.07,
  /** Icosphere subdivision: 2 = 180 triangles per puff (round, not faceted; docs/adr/0017). */
  detail: 2,
  /** Front-to-back depth of a cluster as a share of its width. */
  depthShare: 0.18,
  colors: {
    underside: "#f7c2aa",
    middle: "#ffe8d8",
    top: "#ffffff",
    /** Added towards the sun on the side of a puff that faces it. */
    sunlit: "#ffd4a0",
  },
  /** Share of a puff (from the bottom) over which the underside colour blends into the middle. */
  shade: { undersideEnd: 0.2, topStart: 0.45, sunlitAmount: 0.3 },
  /** Brightness multiplier of the cloud material (the fog dims the far ones). */
  gain: 1.18,
  /**
   * Slow drift: the cloud ring swings back and forth around the plaza (a sine, so the clouds
   * never leave the sun side for good). Nothing moves under reduced motion.
   */
  drift: { amplitudeDeg: 16, periodS: 480 },
} as const;
