import type { Object3D } from "three";

/** What the quality tier changes about a district's content. */
export interface DistrictBuildOptions {
  /** Share of the optional vegetation to build (`QUALITY[tier].foliageScale`); 1 builds it all. */
  foliageScale: number;
}

/**
 * A district's content as steps (each run in its own stage, so none blocks a frame) and the last
 * stage, `finish`, which returns what the steps made. A step only collects geometry in memory
 * (nothing is on the graphics card before the merging steps), so a build that is aborted half way
 * frees it by being dropped.
 */
export interface DistrictContent {
  steps: (() => void)[];
  finish: () => Object3D;
}
