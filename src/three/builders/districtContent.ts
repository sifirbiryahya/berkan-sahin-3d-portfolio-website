import type { Object3D } from "three";

import type { ModelSet } from "@/three/models/modelSet";

/** What the quality tier changes about a district's content. */
export interface DistrictBuildOptions {
  /** Share of the optional vegetation to build (`QUALITY[tier].foliageScale`); 1 builds it all. */
  foliageScale: number;
  /** The baked models (docs/adr/0021); a model that is missing is drawn procedurally. Without a set every object is. */
  models?: ModelSet;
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
