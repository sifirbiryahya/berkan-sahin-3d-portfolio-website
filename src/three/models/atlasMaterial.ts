import { DoubleSide, MeshStandardMaterial, Vector2 } from "three";

import { glowAtNight } from "../materials/nightGlow";
import type { AtlasTextures } from "./atlasTextures";

/** The atlas pictures carry roughness and metalness; the scalars only scale them (glTF: both 1). */
const ATLAS_SURFACE = { roughness: 1, metalness: 1 } as const;
/** The surface of a colour-only atlas (docs/adr/0024): painted wood, plastic and cloth. */
const COLOR_ONLY_SURFACE = { roughness: 0.78, metalness: 0 } as const;

/**
 * The normal maps are in the glTF convention (green up) and are not flipped on upload
 * (`flipY = false`), and the geometry has no tangents, so three derives them from the UVs. That is
 * the case in which three's own `GLTFLoader` sets `normalScale.y = -1`; without it the bumps
 * light from the wrong side (dents read as bumps).
 */
const GLTF_NORMAL_SCALE = new Vector2(1, -1);

/**
 * The one material every model of an atlas group is drawn with (one draw call). Colour, normal map
 * (not on tiers without one) and orm come from the group's pictures; following glTF, the roughness
 * map reads the green and the metalness map the blue channel of orm. The material does not own the
 * textures (the cache does). A colour-only group (the fun fair's) glows faintly at night.
 */
export function createAtlasMaterial(textures: AtlasTextures): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    name: `atlas-${textures.group}`,
    map: textures.color,
    // The geometry's colour is white; a room may tint a piece of furniture through it (`tint` of a model item).
    vertexColors: true,
    ...(textures.normal
      ? { normalMap: textures.normal, normalScale: GLTF_NORMAL_SCALE.clone() }
      : {}),
    ...(textures.orm
      ? { roughnessMap: textures.orm, metalnessMap: textures.orm, ...ATLAS_SURFACE }
      : COLOR_ONLY_SURFACE),
    // The sources are double-sided surfaces (a table top, a cushion): after the simplification some
    // of their triangles face against their normals, which a front-face-only material would cut out.
    side: DoubleSide,
  });
  if (!textures.orm) glowAtNight(material);
  return material;
}
