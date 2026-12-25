/**
 * What is only drawn from near (the square's props, the districts' fine detail) fades in and out over
 * this long instead of popping, on every tier (`src/three/world/detailFade.ts`).
 */
export const DETAIL_FADE = { durationS: 0.7 } as const;

/**
 * What the low quality tier (phones) draws more cheaply when it is far away (stage 19A). The fun
 * fair's view from a phone held sideways stood at the tier's limits, and what cost it was the far
 * background, not the fair. Metres; the other tiers are not touched. Plain data.
 */

/**
 * The four houses take six draw calls each. Beyond `beyondM` from the camera to the nearest of them
 * they are drawn as one far version (two meshes), and near again `hysteresisM` closer. At that
 * distance a house is about 30 px wide on a phone held sideways. A screen whose camera orbits
 * further out (`CAMERA.fit`) takes a limit that many times as large, never a smaller one: a phone
 * held upright never swaps.
 */
export const FAR_HOUSES = { beyondM: 100, hysteresisM: 10 } as const;

/**
 * The square's wild flowers are about a pixel from far off. They lie in a ring round the plaza, so
 * the distance is measured from the reference camera (`referenceEye`) to the plaza's middle: beyond
 * `beyondM` even the nearest flower is some 40 m away.
 */
export const FAR_FLOWERS = { beyondM: 115, hysteresisM: 10 } as const;

/**
 * The garden's small Poly Haven models (benches, planters, tools, the fire pit) are a few pixels
 * each from the far districts. The limit is a district detail's (`DISTRICT_DETAIL_FLAG`): from the
 * garden's bounds, and only `detailReach` of it counts on the tier (0.6 on low, so 90 m there).
 */
export const GARDEN_MODELS_SEEN_WITHIN_M = 150;
