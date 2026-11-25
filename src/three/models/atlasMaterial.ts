import { MeshStandardMaterial } from "three";

import type { AtlasTextures } from "./atlasTextures";

/** The atlas pictures carry roughness and metalness; the scalars only scale them (glTF: both 1). */
const ATLAS_SURFACE = { roughness: 1, metalness: 1 } as const;

/**
 * The one material every model of an atlas group is drawn with (one draw call). Colour, normal map
 * (not on tiers without one) and orm come from the group's pictures; following glTF, the roughness
 * map reads the green and the metalness map the blue channel of orm. The material does not own the
 * textures (the cache does).
 */
export function createAtlasMaterial(textures: AtlasTextures): MeshStandardMaterial {
  return new MeshStandardMaterial({
    name: `atlas-${textures.group}`,
    map: textures.color,
    ...(textures.normal ? { normalMap: textures.normal } : {}),
    roughnessMap: textures.orm,
    metalnessMap: textures.orm,
    ...ATLAS_SURFACE,
  });
}
