import { NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from "three";

import { TEXTURES, type TextureName } from "@/config/materials";

export type TextureRole = "color" | "normal";

export interface TextureFile {
  name: TextureName;
  role: TextureRole;
  url: string;
}

/** Every texture file to load (normal maps only when the quality tier uses them). */
export function listTextureFiles(withNormalMaps: boolean): TextureFile[] {
  const files: TextureFile[] = [];
  for (const [name, set] of Object.entries(TEXTURES) as [
    TextureName,
    (typeof TEXTURES)[TextureName],
  ][]) {
    files.push({ name, role: "color", url: set.color });
    if (withNormalMaps && "normal" in set) files.push({ name, role: "normal", url: set.normal });
  }
  return files;
}

/**
 * Colour space, wrapping and filtering of a loaded texture. Colour maps are sRGB, normal maps are
 * data (no colour space). Call it in the loader callback, before the first upload to the GPU.
 */
export function configureTexture(texture: Texture, role: TextureRole, anisotropy: number): Texture {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = role === "color" ? SRGBColorSpace : NoColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
