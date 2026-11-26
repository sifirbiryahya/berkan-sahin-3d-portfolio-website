import { LinearSRGBColorSpace, SRGBColorSpace, TextureLoader, type Texture } from "three";

import { atlasUrls } from "@/config/modelAtlas";
import { QUALITY, type QualityTier } from "@/config/quality";

/**
 * The pictures of one atlas group (docs/adr/0022): colour (sRGB), the normal map (only on tiers that
 * use normal maps) and orm (occlusion red, roughness green, metalness blue; linear data).
 */
export interface AtlasTextures {
  group: string;
  tier: QualityTier;
  color: Texture;
  normal: Texture | null;
  orm: Texture;
}

/**
 * Colour space and filtering of an atlas picture. The UVs come from glTF, whose v = 0 is the first
 * image row, so the picture is not flipped; mip maps stay on (they are why the tiles are padded).
 */
function configure(texture: Texture, srgb: boolean, anisotropy: number): Texture {
  texture.flipY = false;
  texture.generateMipmaps = true;
  texture.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/** Download and set up the pictures of a group for a tier. Rejects when one of them fails. */
export async function loadAtlasTextures(
  group: string,
  tier: QualityTier,
  loader: TextureLoader = new TextureLoader(),
): Promise<AtlasTextures> {
  const urls = atlasUrls(group, tier);
  const { anisotropy } = QUALITY[tier];
  // allSettled, not all: when one picture fails the others keep loading, and the ones that did
  // arrive must be freed (nobody else holds them) before the failure is passed on.
  const [colorResult, normalResult, ormResult] = await Promise.allSettled([
    loader.loadAsync(urls.color),
    urls.normal === null ? Promise.resolve(null) : loader.loadAsync(urls.normal),
    loader.loadAsync(urls.orm),
  ]);
  if (
    colorResult.status === "rejected" ||
    normalResult.status === "rejected" ||
    ormResult.status === "rejected"
  ) {
    for (const result of [colorResult, normalResult, ormResult]) {
      if (result.status === "fulfilled") result.value?.dispose();
    }
    const failed = [colorResult, normalResult, ormResult].find(
      (result) => result.status === "rejected",
    );
    throw failed?.status === "rejected" ? failed.reason : new Error("an atlas picture failed");
  }
  const color = colorResult.value;
  const normal = normalResult.value;
  const orm = ormResult.value;
  return {
    group,
    tier,
    color: configure(color, true, anisotropy),
    normal: normal && configure(normal, false, anisotropy),
    orm: configure(orm, false, anisotropy),
  };
}

interface CacheEntry {
  load: Promise<AtlasTextures | undefined>;
  holders: number;
  textures?: AtlasTextures;
}

const cache = new Map<string, CacheEntry>();

function keyOf(group: string, tier: QualityTier): string {
  return `${group}|${tier}`;
}

/**
 * The pictures of a group for a tier, one download per group and tier however many callers ask.
 * Every call that got textures must `releaseAtlasTextures` them. Never rejects: a failed download
 * resolves to undefined (callers fall back to the procedural versions) and is forgotten, so the
 * next call tries again.
 */
export function acquireAtlasTextures(
  group: string,
  tier: QualityTier,
  load: typeof loadAtlasTextures = loadAtlasTextures,
): Promise<AtlasTextures | undefined> {
  const key = keyOf(group, tier);
  let entry = cache.get(key);
  if (!entry) {
    const created: CacheEntry = {
      holders: 0,
      load: load(group, tier).then(
        (textures) => {
          created.textures = textures;
          return textures;
        },
        () => {
          if (cache.get(key) === created) cache.delete(key);
          return undefined;
        },
      ),
    };
    cache.set(key, created);
    entry = created;
  }
  const holding = entry;
  holding.holders += 1;
  return holding.load.then((textures) => {
    if (!textures) holding.holders -= 1;
    return textures;
  });
}

/** Gives one hold back; the last release frees the pictures and forgets the load. */
export function releaseAtlasTextures(textures: AtlasTextures): void {
  const key = keyOf(textures.group, textures.tier);
  const entry = cache.get(key);
  if (entry?.textures !== textures) return;
  entry.holders -= 1;
  if (entry.holders > 0) return;
  cache.delete(key);
  textures.color.dispose();
  textures.normal?.dispose();
  textures.orm.dispose();
}

/** Number of atlas loads currently cached (tests and diagnostics). */
export function cachedAtlasLoads(): number {
  return cache.size;
}
