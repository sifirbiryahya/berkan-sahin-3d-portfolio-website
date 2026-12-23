import type { MeshStandardMaterial } from "three";

import { NIGHT_GLOW } from "@/config/lighting";

/**
 * Pictured materials that show a little of their own colour at night (stage 18): the fun fair's
 * models stand among hundreds of bulbs, which are drawn but light nothing. A share of the picture
 * itself is given off as light, so the paint is seen as if the bulbs lit it: no light, no extra
 * draw call. A material is let go when it is disposed.
 */
const glowing = new Set<MeshStandardMaterial>();

/** Registers a material whose picture (`map`) glows at night. */
export function glowAtNight(material: MeshStandardMaterial): void {
  material.emissiveMap = material.map;
  material.emissive.setScalar(1);
  material.emissiveIntensity = 0;
  glowing.add(material);
  const release = () => {
    glowing.delete(material);
    material.removeEventListener("dispose", release);
  };
  material.addEventListener("dispose", release);
}

/** Sets the glow for this moment (`night` 0 by day and in the rooms, 1 the full night). */
export function applyNightGlow(night: number): void {
  for (const material of glowing) material.emissiveIntensity = night * NIGHT_GLOW.picture;
}
