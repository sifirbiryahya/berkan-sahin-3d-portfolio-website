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
  exposure: 1.05,

  sun: { color: "#ffd9a8", intensity: 3.2, azimuthDeg: -35, elevationDeg: 36 },
  hemisphere: { skyColor: "#8fa8d6", groundColor: "#c9a98a", intensity: 1.1 },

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
  fog: { color: "#e8c2a0", density: 0.0018 },

  /** The sky dome: a vertical gradient with a glow around the sun. */
  sky: {
    radius: 500,
    horizon: "#f0c49a",
    middle: "#b4b8d6",
    zenith: "#4f78c0",
    sunGlow: "#ffd29a",
    sunGlowPower: 64,
    /** Heights (sine of the elevation) where the gradient reaches the middle and the zenith colour. */
    middleHeight: 0.07,
    zenithHeight: 0.38,
  },

  sea: {
    deep: "#0b6a8c",
    shallow: "#38b9bd",
    /** Colour of the sky as the water mirrors it. */
    reflect: "#a9cde4",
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
    fresnelPower: 4,
    fresnelBase: 0.04,
    glintPower: 90,
    glintStrength: 1.2,
    /** Waves fade with distance: slope / (1 + distance * this). */
    waveFade: 0.03,
  },

  /** Warm glow of windows and lanterns (they are emissive, not lights). */
  glow: { color: "#ffb347" },
} as const;
