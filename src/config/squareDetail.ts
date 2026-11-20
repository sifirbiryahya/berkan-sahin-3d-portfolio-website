/**
 * The square's small props (lanterns, planters, benches, wells, flower bushes, and at night the
 * lantern pools and fireflies) are dots from the far districts, yet each costs a draw call. They
 * are hidden when the camera is further than `beyondM` from the square's props, and shown again
 * once it is `hysteresisM` closer (the same rule as the districts', docs/adr/0019, 12E). Both
 * grow with the screen's `CAMERA.fit` scale (a narrow screen's camera orbits further out), see
 * `squareDetailLimits`.
 *
 * `far` is a second, further layer for the square's large props (the fountain, the treehouse, the
 * bushes and rose bushes, the quay fences): each is only a few pixels from the far districts (the
 * fun-fair is about 90 m from the square), yet together they cost about a dozen draw calls. Houses,
 * trees, the mountains and the sea are never hidden, so the horizon does not change.
 *
 * `beyondM - hysteresisM` stays beyond `CAMERA.distance.max` (a unit test pins it, for both
 * layers): the static shadow map is drawn while the player is in the square and the camera is at
 * most that far from it, and these props cast shadows, so they must be drawn then.
 */
export const SQUARE_DETAIL = {
  view: { beyondM: 60, hysteresisM: 10 },
  far: { beyondM: 85, hysteresisM: 10 },
  /** The cats, dogs and pigeons of the plaza: hidden (and not stepped) from this far, measured to the plaza's disc. */
  life: { beyondM: 60, hysteresisM: 10 },
} as const;
