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
  distance: { default: 24, min: 14, max: 40 },
  /** Elevation above the ground: lower when zoomed in, higher when zoomed out. */
  elevationDeg: { atMinDistance: 15, atMaxDistance: 26 },
  /** The camera looks at the target plus this offset (a little above and ahead of the feet). */
  lookAtOffset: { x: 7, y: 3, z: -16 },
  /** Exponential smoothing rates (per second): higher = snappier. */
  smoothing: { follow: 6, zoom: 8 },
  /** The followed point stays this far inside the walkable area's outline (nothing but lawn shows). */
  followBoundsInsetM: 2,
  /** Metres of zoom per mouse-wheel notch. */
  wheelZoomStep: 2,
  /** Wheel movement that counts as one notch: a mouse notch is 100 px; a trackpad sends many small ones. */
  wheelPixelsPerNotch: 100,
  /** `WheelEvent.deltaMode` LINE and PAGE events are scaled to pixels by these. */
  wheelLinePixels: 16,
  wheelPagePixels: 800,
  /**
   * The vertical field of view is fixed, so a portrait screen sees less width. Below this aspect
   * the distance grows by `referenceAspect / aspect`, at most `portraitScaleMax` times.
   */
  referenceAspect: 16 / 9,
  portraitScaleMax: 3.1,
  /**
   * A narrow screen also looks down more steeply and less far ahead, so the plaza fills the tall
   * frame instead of leaving half of it to the sky. The blend grows from 0 at `referenceAspect`
   * to 1 at `fullAspect` (a 9:19 phone); at 1 the elevation is raised by `elevationBoostDeg` and
   * the look-ahead shrinks to `lookAheadShare` of `lookAtOffset.z`.
   */
  portrait: { fullAspect: 0.46, elevationBoostDeg: 9, lookAheadShare: 0.55 },
} as const;
