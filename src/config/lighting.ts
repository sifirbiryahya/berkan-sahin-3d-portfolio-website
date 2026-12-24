import type { QualityTier } from "./quality";
import { COAST_X } from "./world";

/**
 * Image-based light (docs/adr/0017): the sky and a warm ground filtered into a PMREM that lights
 * every standard material from every side (`SceneEnvironment`). Made from a small copy of the sky
 * (`sceneRadius` metres, inside the cube camera's `near`/`far`), at `size` per tier, again when
 * the sky has changed by more than `changeThreshold` (a fingerprint of its colours) and at most every
 * `regenerateS` seconds. Its strength on the square and in a room; with it the hemisphere fill is
 * scaled by `hemisphereScale` (the environment does much of what the fill did).
 */
/**
 * The size of three's PMREM target for a cube edge (`PMREMGenerator._setSize` and
 * `_allocateTargets`): the edge rounds down to a power of two; three faces wide (at least 112
 * texels), four tall. The materials' programs depend on its height.
 */
export function pmremTargetSize(cubeSize: number): { width: number; height: number } {
  const edge = 2 ** Math.floor(Math.log2(cubeSize));
  return {
    width: PMREM_LAYOUT.widthFaces * Math.max(edge, PMREM_LAYOUT.minEdge),
    height: PMREM_LAYOUT.heightFaces * edge,
  };
}

const PMREM_LAYOUT = { widthFaces: 3, heightFaces: 4, minEdge: 112 } as const;

export const ENVIRONMENT = {
  size: { low: 64, medium: 128, high: 128 },
  sceneRadius: 50,
  groundDepth: 2,
  ground: "#6b5440",
  /**
   * The ground the sky copy stands on at night (the warm ground above by day, blended to this with
   * the palette's `night`): a dark steel grey, so a warm brown does not fill the night's shadows.
   */
  groundNight: "#3a3f47",
  /**
   * How much of the sky's colour the image-based light keeps (1 = the sky as drawn, 0 = a grey of
   * the same brightness). The sky's blue would fill every shadow with the colour a dark red lacks
   * and turn it plum; the drawn sky keeps its colours, only this copy is dulled (stage 15 QA).
   */
  skyColorShare: 0.06,
  near: 0.1,
  far: 100,
  changeThreshold: 0.004,
  regenerateS: 2,
  /**
   * The filter's shader is heavy to compile (seconds on Windows' D3D): the scene loads with a plain
   * stand-in of the same size, this colour (linear, about the sky's average). The shader is then
   * compiled in parallel and the real environment made when it is done; a browser that cannot do
   * that makes it this long after the scene is up.
   */
  deferS: 1.5,
  placeholder: "#8fa2b0",
  intensity: { square: 0.9, room: 0.22 },
  hemisphereScale: 0.55,
} as const;

/**
 * Light, sky, fog and colour of the warm sunset atmosphere (docs/design/01). Plain data; the
 * starting values are tuned against screenshots. Angles in degrees, colours as hex strings.
 *
 * Sun direction: the light comes FROM `azimuthDeg` (0 = south/+z behind the camera, 90 = east/+x,
 * -90 = west/-x) at `elevationDeg` above the horizon.
 */
export const LIGHTING = {
  /** "neutral" keeps the palette's hues; "aces" is the A/B alternative. */
  toneMapping: "neutral" as "neutral" | "aces",
  exposure: 1.25,

  sun: { color: "#ffcf94", intensity: 4.4, azimuthDeg: -35, elevationDeg: 32 },
  /**
   * The fill is a steel grey, not the sky blue (owner rule, stage 15 QA): a blue fill lit the
   * shadows with the one colour a dark red lacks, and dark reds and browns turned plum or violet
   * there (red albedo times a blue light has more blue than green). The ground leans warm.
   */
  hemisphere: { skyColor: "#9aa7b5", groundColor: "#e8b274", intensity: 1.6 },

  /** Static shadow of the sun over the plaza (map size comes from the quality tier). */
  shadow: {
    /** Half-width of the orthographic shadow frustum in metres: the plaza and the quay. */
    extent: COAST_X + 4,
    /**
     * In a district the frustum is centred on it instead and reaches its half diagonal plus this
     * (docs/adr/0019); the map is drawn once more whenever the player changes region.
     */
    districtMarginM: 4,
    lightDistance: 80,
    near: 1,
    far: 140,
    bias: -0.0005,
    normalBias: 0.04,
    /**
     * Soft edges: three's PCF filter spreads its samples over this many texels (docs/adr/0017;
     * 1 was the hard edge of the low-poly look).
     */
    radius: 3.5,
  },

  /** Exponential fog, tinted like the horizon so the far scenery melts into the sky. */
  fog: { color: "#f6d6ae", density: 0.0008 },

  /**
   * The sky dome: a vertical gradient plus the sun. The sun that is DRAWN (and glints on the sea)
   * stands over the sea in front of the camera, which looks north; the light that shades the plaza
   * (`sun` above) comes from behind the camera so the house fronts are lit. The two are decoupled on
   * purpose: a backlit plaza would hide the very doors the visitor is meant to click.
   */
  sky: {
    radius: 500,
    horizon: "#f6d6ae",
    middle: "#5eb0e0",
    zenith: "#2a6fd6",
    /** Heights (sine of the elevation) where the gradient reaches the middle and the zenith colour. */
    middleHeight: 0.08,
    zenithHeight: 0.42,
    sun: {
      azimuthDeg: 150,
      elevationDeg: 12,
      color: "#fff4d8",
      /** Radius of the bright disc and the width of its soft edge, in degrees. */
      discSizeDeg: 2.2,
      discFeatherDeg: 1.1,
      /** Close halo: colour, exponent of the falloff and strength. */
      haloColor: "#ffd9a2",
      haloPower: 26,
      haloStrength: 1.1,
      /** Wide golden glow over the horizon on the sun's side. */
      glowColor: "#ffc474",
      glowPower: 2.8,
      glowStrength: 0.38,
    },
  },

  sea: {
    deep: "#0a5f8f",
    shallow: "#4cc9c0",
    /** Colour of the sky as the water mirrors it. */
    reflect: "#4f9bdc",
    /**
     * The water darkens towards the horizon: between these camera distances (metres) it mixes
     * towards `color` by up to `strength`.
     */
    horizon: { color: "#06406a", start: 60, end: 620, strength: 0.75 },
    /** How far the sea plane reaches in every direction. */
    extent: 2000,
    /** Wave speed (units of the sea shader's phase per second); 0 when reduced motion is on. */
    waveSpeed: 0.6,
    /** Wave components: heading in degrees, wavelength in metres, slope strength. */
    waves: [
      { headingDeg: 20, wavelength: 18, slope: 0.05 },
      { headingDeg: 75, wavelength: 9, slope: 0.04 },
      { headingDeg: -30, wavelength: 5, slope: 0.035 },
      { headingDeg: 130, wavelength: 2.6, slope: 0.025 },
    ],
    /** Water near the quay is this many metres wide of shallow colour. */
    shallowRange: 30,
    /** Fresnel reflection of the sky: exponent and the share reflected at a head-on view. */
    fresnelPower: 5,
    fresnelBase: 0.04,
    glintPower: 90,
    glintStrength: 1.2,
    /** Waves fade with distance: slope / (1 + distance * this). */
    waveFade: 0.03,
    /** White water: along the shores (quay, islands) and on the wave crests. */
    foam: {
      color: "#fff6e8",
      /** Shore foam: reach in metres, solid share of it, wash speed, noise scale (1 / metres), breakup. */
      shore: {
        width: 5.5,
        solid: 0.35,
        speed: 0.9,
        scale: 0.4,
        breakup: 0.8,
        strength: 1,
        /**
         * The noise that tears the surf: how fast the breakup noise drifts along x and the lace noise
         * along z (per unit of the wash clock), the lace noise scale as a multiple of `scale`, and how
         * far the breakup noise shifts the phase of the wash (radians per noise unit).
         */
        noise: { breakupDrift: 0.2, laceDrift: 0.35, laceScale: 2.7, washPhase: 6 },
        /**
         * The wash: phase change per metre of x + z (each stretch of shore has its own phase), the
         * least reach as a share of `width`, and how far the lace noise tears the front (in reach units).
         */
        wash: { spatialPhase: 0.06, minReach: 0.35, laceTear: 0.7 },
        /** Distance used where the quay does not reach (a large number, in metres). */
        noQuayDistance: 10_000,
      },
      /**
       * Crest foam: where the wave height passes the threshold (0..1), noise scale and strength; the
       * drift of the patch noise per second along x and z; the fine grain on top of the patches
       * (scale as a multiple of `scale`, drift per second, the share of foam the grain never removes).
       */
      crest: {
        threshold: 0.5,
        soft: 0.2,
        scale: 0.1,
        breakup: 1,
        strength: 0.6,
        drift: { x: 0.15, z: 0.05 },
        grain: { scale: 5, drift: 0.2, floor: 0.55 },
      },
      /**
       * The crest foam fades out between these camera distances (it would only shimmer far away);
       * the surf fades between `far` and `far * goneFactor`.
       */
      fade: { near: 90, far: 320, goneFactor: 2.5 },
    },
  },

  /** Warm glow of windows and lanterns (they are emissive, not lights). */
  glow: { color: "#ffb347" },
} as const;

/**
 * Which sea shader a quality tier draws (docs/adr/0011, addendum). "full": surf along the quay and
 * around the rocks and foam on the wave crests, all torn up by value noise. "cheap": the same water
 * (waves, palette, Fresnel reflection, sun glint, horizon darkening) with one plain surf band along
 * the quay, no noise, no rock loop, no crest foam.
 */
export type SeaVariant = "full" | "cheap";

export const SEA_VARIANT_BY_TIER: Record<QualityTier, SeaVariant> = {
  low: "cheap",
  medium: "full",
  high: "full",
};

/**
 * Night colour of the surfaces that read as flat grey under the moon (stage 15F): the sand of the
 * beach and the gym floor (the `sand` material, which only they use) and the pier's planks. By night their colour is
 * multiplied by `tint` times `gain`, faded in with the time of day's `night`: the planks go warm
 * and brighter (wood near lamps), the sand a little cool and brighter (moonlit sand). Hexes are
 * sRGB; the warm light near lamps and bulbs comes from the pools (`config/nightPools.ts`).
 */
export const NIGHT_SURFACES = {
  sand: { tint: "#d9e4ff", gain: 1.6 },
  planks: { tint: "#ffe0b0", gain: 1.7 },
} as const;

export type NightSurfaceName = keyof typeof NIGHT_SURFACES;

/** How much of their own colour the fun fair's pictured models give off at full night (`nightGlow.ts`). */
export const NIGHT_GLOW = { picture: 0.3 } as const;
