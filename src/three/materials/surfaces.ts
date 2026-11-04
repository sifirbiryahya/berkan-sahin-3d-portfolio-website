import { TEXTURES, type TextureName, type TextureSet } from "@/config/materials";

/** The textured surfaces of the scene (each one is a shared material in the `MaterialSet`). */
export type SurfaceName = "paving" | "roof" | "rock" | "plaster" | "planks" | "stone" | "timber";

/** Which texture pack a surface uses (stone is cobble masonry, timber is dark planks). */
export const SURFACE_TEXTURE: Record<SurfaceName, TextureName> = {
  paving: "paving",
  roof: "roof",
  rock: "rock",
  plaster: "plaster",
  planks: "planks",
  stone: "paving",
  timber: "planks",
};

export interface SurfaceUV {
  tileSizeM: number;
  aspect: number;
}

/** Texture scale of a surface: what `applyWorldUV` needs to bake into the geometry. */
export function surfaceUV(surface: SurfaceName): SurfaceUV {
  const set: TextureSet = TEXTURES[SURFACE_TEXTURE[surface]];
  return { tileSizeM: set.tileSizeM, aspect: set.aspect ?? 1 };
}
