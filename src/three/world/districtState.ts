import type { Group } from "three";

import type { DistrictId } from "@/config/districts";

/**
 * The districts built so far (docs/adr/0019). Plain mutable data shared by reference, like the
 * player's simulation: the build fills it, and whoever looks up a district's moving parts (the
 * swings, later the rides) compares `revision` with the one it saw last and looks again.
 */
export interface DistrictState {
  /** Grows every time a district is added or the districts are torn down. */
  revision: number;
  groups: Map<DistrictId, Group>;
  /** A district has been built before: what is built now replaces it (a tier change). */
  builtOnce: boolean;
}

export function createDistrictState(): DistrictState {
  return { revision: 0, groups: new Map(), builtOnce: false };
}

/** A district has been built and added to the world. */
export function recordDistrict(state: DistrictState, id: DistrictId, group: Group): void {
  state.groups.set(id, group);
  state.revision += 1;
  state.builtOnce = true;
}

/** The districts were torn down (an unmount or a rebuilt world). */
export function clearDistricts(state: DistrictState): void {
  state.groups.clear();
  state.revision += 1;
}
