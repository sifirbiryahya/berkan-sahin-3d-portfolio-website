/**
 * Post-processing of the `high` quality tier (docs/adr/0011): a low-key bloom, a gentle vignette
 * and the tone mapping the renderer would otherwise apply itself. Plain data (no three types):
 * `src/three/world/PostFX.tsx` turns it into effects.
 *
 * Bloom works on the linear, un-tone-mapped colours. Sunlit walls and clouds stay below the
 * threshold; the glowing glass is multiplied by `glassGain` while the composer runs so windows and
 * lanterns (and the sun's halo, the glints on the sea) are the only things that pass it.
 */
export const POSTFX = {
  /** Visitors who asked for less data get no extra chunk and no extra render targets. */
  reducedDataQuery: "(prefers-reduced-data: reduce)",

  /**
   * MSAA samples of the composer's input buffer (the canvas' own `antialias` does not reach it).
   * 2 matches the look of the 4 on the other tiers for these hard low-poly edges; 0 leaves
   * stair-steps and dashes on thin roof lines. Every sample costs a full half-float colour and depth
   * copy, so this is the main memory item.
   */
  multisampling: 2,

  bloom: {
    intensity: 1.35,
    luminanceThreshold: 0.9,
    luminanceSmoothing: 0.3,
    /** Mip-blur spread, 0..1 (small: a halo around the light, not a veil over the picture). */
    radius: 0.65,
    /** Levels of the mip chain; fewer levels = less memory and a tighter glow. */
    levels: 5,
  },

  /**
   * Ambient occlusion (N8AO, docs/adr/0017): the creases where walls meet the ground, under eaves,
   * between leaves and round the feet of things darken as they do in real light. World-space
   * radius (metres), how fast it fades with depth difference, strength, the sample quality, and at
   * half resolution (a quarter of the pixels; depth-aware upsampling keeps edges clean).
   */
  ao: {
    radius: 1.6,
    distanceFalloff: 1,
    intensity: 2.2,
    quality: "medium" as const,
    halfRes: true,
  },

  /** `offset` is where the darkening starts (0 centre .. 1 corner), `darkness` how strong it gets. */
  vignette: { offset: 0.22, darkness: 0.62 },

  /** Brightness multiplier of the window / lantern glass while the composer runs. */
  glassGain: 2.6,

  /** Memory model (see `estimatePostFxMegabytes`): bytes per pixel of the half-float targets. */
  memory: {
    colorBytes: 8,
    depthBytes: 4,
    /** The bloom mip chain (all levels, down and up) in units of one full-resolution colour target. */
    bloomChainShare: 0.9,
    /**
     * The occlusion pass's own targets (its depth copy, the occlusion and the two denoise buffers,
     * at half resolution) in units of one full-resolution colour target.
     */
    aoShare: 0.75,
  },
} as const;
