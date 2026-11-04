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

  sun: { color: "#ffb870", intensity: 2.8, azimuthDeg: -50, elevationDeg: 22 },
  hemisphere: { skyColor: "#8fa8d6", groundColor: "#b07a4f", intensity: 0.9 },

  /** Static shadow of the sun over the plaza (map size comes from the quality tier). */
  shadow: {
    /** Half-width of the orthographic shadow frustum in metres. */
    extent: 36,
    lightDistance: 80,
    near: 1,
    far: 140,
    bias: -0.0005,
    normalBias: 0.04,
  },

  /** Exponential fog, tinted like the horizon so the far scenery melts into the sky. */
  fog: { color: "#d9a78a", density: 0.0035 },

  /** The sky dome: a vertical gradient with a glow around the sun. */
  sky: {
    radius: 500,
    horizon: "#f2b98a",
    middle: "#d58f7a",
    zenith: "#5f78b8",
    sunGlow: "#ffd29a",
    sunGlowPower: 64,
  },

  sea: {
    deep: "#0f5f78",
    shallow: "#2aa0a8",
    /** How far the sea plane reaches in every direction. */
    extent: 2000,
    /** Wave speed (units of the sea shader's phase per second); 0 when reduced motion is on. */
    waveSpeed: 0.6,
  },

  /** Warm glow of windows and lanterns (they are emissive, not lights). */
  glow: { color: "#ffb347" },
} as const;
