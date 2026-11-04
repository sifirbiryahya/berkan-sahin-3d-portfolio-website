/**
 * The follow camera of the town square (docs/design/01: the character seen from behind and above,
 * a fixed angle, limited zoom, no rotation). Plain data; `src/three/camera` turns it into a rig.
 * Distances are metres, angles degrees.
 */
export const CAMERA = {
  /** Vertical field of view. */
  fovDeg: 48,
  near: 1,
  far: 900,
  /** 0 = directly behind the character, looking north (-z). The angle is fixed (no rotation). */
  azimuthDeg: 0,
  /** Orbit distance from the target. The wheel zooms between `min` and `max`. */
  distance: { default: 14, min: 9, max: 24 },
  /** Elevation above the ground: lower when zoomed in, higher when zoomed out. */
  elevationDeg: { atMinDistance: 26, atMaxDistance: 38 },
  /** The camera looks at the target plus this offset (a little above and ahead of the feet). */
  lookAtOffset: { x: 0, y: 1.3, z: -3 },
  /** Exponential smoothing rates (per second): higher = snappier. */
  smoothing: { position: 5, zoom: 8 },
  /** Metres of zoom per mouse-wheel notch. */
  wheelZoomStep: 1.2,
  /**
   * The vertical field of view is fixed, so a portrait screen sees less width. Below this aspect
   * the distance grows by `referenceAspect / aspect`, at most `portraitScaleMax` times.
   */
  referenceAspect: 16 / 9,
  portraitScaleMax: 1.8,
} as const;
