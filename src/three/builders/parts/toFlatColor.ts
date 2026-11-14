import { Color, type BufferGeometry } from "three";

import { MATERIAL_GAIN } from "@/config/builders";
import { TEXTURES, type TextureSet } from "@/config/materials";

import type { MaterialSet } from "@/three/materials/createMaterialSet";
import { SURFACE_TEXTURE, type SurfaceName } from "@/three/materials/surfaces";

/**
 * What a textured surface does to a vertex colour (the material's gain, times the texture's
 * average colour when the material is textured). The untextured tiers only have the gain.
 */
export function flatColorTint(mats: MaterialSet, surface: SurfaceName): Color {
  const tint = new Color().setScalar(MATERIAL_GAIN[surface]);
  if (!mats[surface].map) return tint;
  const { meanColor }: TextureSet = TEXTURES[SURFACE_TEXTURE[surface]];
  if (!meanColor) throw new Error(`Texture of surface "${surface}" has no meanColor`);
  return tint.multiply(new Color(meanColor));
}

/**
 * Make a part drawn on a textured material look the same on the plain `flat` material: its vertex
 * colours are multiplied by `flatColorTint`, so one mesh can carry parts of several surfaces
 * (a boat's hull, timber and sails) in a single draw call. The part must be `prepare`d and
 * painted; it is changed in place and returned.
 */
export function toFlatColor(
  geometry: BufferGeometry,
  surface: SurfaceName,
  mats: MaterialSet,
): BufferGeometry {
  const tint = flatColorTint(mats, surface);
  const color = geometry.getAttribute("color");
  for (let i = 0; i < color.count; i += 1) {
    color.setXYZ(i, color.getX(i) * tint.r, color.getY(i) * tint.g, color.getZ(i) * tint.b);
  }
  color.needsUpdate = true;
  return geometry;
}
