/**
 * The player character: body, movement feel, animation and the target marker. Plain data
 * (metres, seconds, degrees); `src/three/movement` and `src/three/character` read it.
 * Speeds and turn rates are starting values, tuned by walking the square.
 */
/** The top walking speed; the walk clip plays at timeScale 1 at this speed. */
const MAX_SPEED_MPS = 4.5;

export const CHARACTER = {
  /** Which way the character faces at the start: 180 = north, away from the camera. */
  spawnYawDeg: 180,

  input: {
    /** A right click whose ray meets the ground farther than this is ignored (near the horizon). */
    maxPickDistanceM: 300,
    /** Where `requestIdleCallback` is missing (Safari), the grid is built after this delay. */
    idleFallbackMs: 500,
  },

  /** Placeholder body (a capsule as tall as a person). Replaced by a GLTF in stage 8. */
  body: {
    heightM: 1.8,
    radiusM: 0.25,
    color: "#e63946",
    segments: { cap: 4, radial: 8 },
    /** A small ball on the front so the facing direction is visible. */
    nose: { radiusM: 0.1, forwardM: 0.26, heightM: 1.45, color: "#f4ede0" },
  },

  motion: {
    maxSpeedMps: MAX_SPEED_MPS,
    accelerationMps2: 14,
    decelerationMps2: 12,
    /** Closer than this to the end of the path counts as arrived. */
    arriveEpsilonM: 0.02,
    /** While braking never slow below this, so the last metre is reached in finite time. */
    minApproachSpeedMps: 0.4,
    turn: {
      /** Exponential smoothing of the facing (per second); higher = snappier. */
      smoothingPerS: 10,
      /** The facing never turns faster than this. */
      maxRateDegPerS: 540,
      /** At this heading error the character is slowed to `minSpeedFactor`; none below ~0. */
      slowdownAngleDeg: 70,
      minSpeedFactor: 0.35,
    },
  },

  animation: {
    /** Clip names a GLTF is expected to carry. */
    clips: { idle: "Idle", walk: "Walk" },
    crossfadeS: 0.25,
    /** Walking starts above `enter` and stops below `exit` (hysteresis: no flicker). */
    walkEnterMps: 0.35,
    walkExitMps: 0.15,
    /** The walk clip plays at timeScale 1 at this ground speed. */
    referenceWalkSpeedMps: MAX_SPEED_MPS,
  },

  /** What the capsule does so a walk is readable (a real model ignores this). */
  placeholder: {
    bobAmplitudeM: 0.05,
    /** Distance covered per bob cycle. */
    bobStrideM: 1.1,
    leanDeg: 6,
  },

  /** The static shadow map does not follow a moving object, so the character gets a blob. */
  shadow: { radiusM: 0.55, opacity: 0.35, y: 0.02, segments: 24, color: "#000000" },

  /** Flat discs on the ground (shadow, marker) are pulled towards the camera by this offset. */
  decal: { polygonOffset: -1 },

  /** The ring that appears where the visitor clicked (the snapped target). */
  marker: {
    innerRadiusM: 0.35,
    outerRadiusM: 0.5,
    segments: 40,
    y: 0.04,
    color: "#f2c14e",
    durationS: 1.1,
    /** The ring grows to this multiple of its size while it fades (not under reduced motion). */
    endScale: 2.2,
    startOpacity: 0.95,
  },
} as const;
