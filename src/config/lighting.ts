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

  sun: { color: "#ffc27c", intensity: 4.4, azimuthDeg: -35, elevationDeg: 32 },
  hemisphere: { skyColor: "#7aa8f2", groundColor: "#ebb678", intensity: 1.6 },

  /** Static shadow of the sun over the plaza (map size comes from the quality tier). */
  shadow: {
    /** Half-width of the orthographic shadow frustum in metres: the plaza (radius 20) and the quay. */
    extent: 28,
    lightDistance: 80,
    near: 1,
    far: 140,
    bias: -0.0005,
    normalBias: 0.04,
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
    middle: "#62a8f0",
    zenith: "#2a6fd6",
    /** Heights (sine of the elevation) where the gradient reaches the middle and the zenith colour. */
    middleHeight: 0.08,
    zenithHeight: 0.42,
    sun: {
      azimuthDeg: 150,
      elevationDeg: 12,
      color: "#fff4d8",
      /** Radius of the bright disc and the width of its soft edge, in degrees. */
      discSizeDeg: 1.8,
      discFeatherDeg: 0.9,
      /** Close halo: colour, exponent of the falloff and strength. */
      haloColor: "#ffd9a2",
      haloPower: 40,
      haloStrength: 0.8,
      /** Wide golden glow over the horizon on the sun's side. */
      glowColor: "#ffc690",
      glowPower: 3.5,
      glowStrength: 0.22,
    },
  },

  sea: {
    deep: "#0a5f8f",
    shallow: "#4cc9c0",
    /** Colour of the sky as the water mirrors it. */
    reflect: "#4f9bdc",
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
      shore: { width: 5.5, solid: 0.35, speed: 0.9, scale: 0.4, breakup: 0.8, strength: 1 },
      /** Crest foam: where the wave height passes the threshold (0..1), noise scale and strength. */
      crest: { threshold: 0.5, soft: 0.2, scale: 0.1, breakup: 1, strength: 0.6 },
      /** Foam fades out between these camera distances (it would only shimmer far away). */
      fade: { near: 90, far: 320 },
    },
  },

  /** Warm glow of windows and lanterns (they are emissive, not lights). */
  glow: { color: "#ffb347" },
} as const;
