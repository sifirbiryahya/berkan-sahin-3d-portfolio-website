import { Color } from "three";

import { MATERIAL_GAIN } from "@/config/builders";
import { NIGHT_SURFACES, type NightSurfaceName } from "@/config/lighting";

import type { MaterialSet } from "../materials/createMaterialSet";

/** The colour a surface's material has by day (the `sand` material is white; the planks carry their gain). */
const DAY_COLOR: Readonly<Record<NightSurfaceName, number>> = {
  sand: 1,
  planks: MATERIAL_GAIN.planks,
};

const tints = new Map<NightSurfaceName, Color>();
const scratch = new Color();

function tintOf(name: NightSurfaceName): Color {
  let tint = tints.get(name);
  if (!tint) {
    tint = new Color(NIGHT_SURFACES[name].tint).multiplyScalar(NIGHT_SURFACES[name].gain);
    tints.set(name, tint);
  }
  return tint;
}

/**
 * The colour of a night-lit surface: its day colour multiplied by a tint and a gain that fade in
 * with `night` (0 = as built by day, 1 = the full night look). Sand (its own `sand` material, so
 * nothing else is tinted: not the character, the animals, the trees or the water) turns a
 * little cool and brighter, so it is not a flat grey under the moon; the pier planks turn warmer
 * and brighter, so they read as wood and the lamps' pools have something to light. The result is
 * written to `out`.
 */
export function nightSurfaceColor(name: NightSurfaceName, night: number, out: Color): Color {
  const dayColor = DAY_COLOR[name];
  out.setScalar(1).lerp(tintOf(name), night).multiplyScalar(dayColor);
  return out;
}

/** Set the night-lit materials for this moment (`night` 0 puts them back as built). */
export function applyNightSurfaces(materials: MaterialSet, night: number): void {
  materials.sand.color.copy(nightSurfaceColor("sand", night, scratch));
  materials.planks.color.copy(nightSurfaceColor("planks", night, scratch));
}
