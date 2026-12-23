import { LinearSRGBColorSpace, SRGBColorSpace, type Texture } from "three";

import { atlasUrls } from "@/config/modelAtlas";
import { QUALITY, type QualityTier } from "@/config/quality";

import { createPictureLoader, type PictureLoader } from "./pictureLoader";

/**
 * The pictures of one atlas group (docs/adr/0022): colour (sRGB), the normal map (only on tiers that
 * use normal maps) and orm (occlusion red, roughness green, metalness blue; linear data).
 */
export interface AtlasTextures {
  group: string;
  tier: QualityTier;
  color: Texture;
  normal: Texture | null;
  /** Missing in a colour-only atlas (docs/adr/0024). */
  orm: Texture | null;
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

/**
 * Download and set up the pictures of a group for a tier. Rejects when one of them fails.
 * `onPicture` is called as each one arrives.
 */
export async function loadAtlasTextures(
  group: string,
  tier: QualityTier,
  loader: Pick<PictureLoader, "loadAsync"> = createPictureLoader(),
  onPicture?: () => void,
): Promise<AtlasTextures> {
  const urls = atlasUrls(group, tier);
  const { anisotropy } = QUALITY[tier];
  const picture = async (url: string) => {
    const texture = await loader.loadAsync(url);
    onPicture?.();
    return texture;
  };
  // allSettled, not all: when one picture fails the others keep loading, and the ones that did
  // arrive must be freed (nobody else holds them) before the failure is passed on.
  const [colorResult, normalResult, ormResult] = await Promise.allSettled([
    picture(urls.color),
    urls.normal === null ? Promise.resolve(null) : picture(urls.normal),
    urls.orm === null ? Promise.resolve(null) : picture(urls.orm),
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
    orm: orm && configure(orm, false, anisotropy),
  };
}

interface CacheEntry {
  load: Promise<AtlasTextures | undefined>;
  holders: number;
  /** The pictures are here (or have failed): nothing is pending any more. */
  settled: boolean;
  /** How many callers have stopped waiting for it (`forgetPendingAtlas`). */
  givenUp: number;
  /** Closes the requests still open. */
  abort: () => void;
  /** Told about every picture that arrives while the load is under way. */
  watchers: Set<() => void>;
}

const cache = new Map<string, CacheEntry>();
/** The load each set of pictures came from, also when the cache has forgotten it (`forgetPendingAtlas`). */
const loadOf = new WeakMap<AtlasTextures, CacheEntry>();

function keyOf(group: string, tier: QualityTier): string {
  return `${group}|${tier}`;
}

/**
 * The pictures of a group for a tier, one download per group and tier however many callers ask.
 * Every call that got textures must `releaseAtlasTextures` them. Never rejects: a failed download
 * resolves to undefined (callers fall back to the procedural versions) and is forgotten, so the
 * next call tries again. `onPicture` is called for every picture that arrives from now on.
 */
export function acquireAtlasTextures(
  group: string,
  tier: QualityTier,
  load: typeof loadAtlasTextures = loadAtlasTextures,
  onPicture?: () => void,
): Promise<AtlasTextures | undefined> {
  const key = keyOf(group, tier);
  let entry = cache.get(key);
  if (!entry) {
    const watchers = new Set<() => void>();
    const arrived = () => watchers.forEach((watcher) => watcher());
    const pictures = createPictureLoader();
    const created: CacheEntry = {
      holders: 0,
      settled: false,
      givenUp: 0,
      abort: pictures.abort,
      watchers,
      load: load(group, tier, pictures, arrived).then(
        (textures) => {
          created.settled = true;
          loadOf.set(textures, created);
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
  if (onPicture) holding.watchers.add(onPicture);
  return holding.load.then((textures) => {
    if (onPicture) holding.watchers.delete(onPicture);
    if (!textures) holding.holders -= 1;
    return textures;
  });
}

/**
 * A caller gives up on a load that has not arrived (it hangs). Once nobody waits for it any more its
 * requests are closed and it is forgotten, so the next call downloads the pictures again instead of
 * waiting for the same dead request. While somebody else still waits, it goes on.
 */
export function forgetPendingAtlas(group: string, tier: QualityTier): void {
  const key = keyOf(group, tier);
  const entry = cache.get(key);
  if (!entry || entry.settled) return;
  entry.givenUp += 1;
  if (entry.givenUp < entry.holders) return;
  cache.delete(key);
  entry.abort();
}

/** Gives one hold back; the last release frees the pictures and forgets the load. */
export function releaseAtlasTextures(textures: AtlasTextures): void {
  const entry = loadOf.get(textures);
  if (!entry || entry.holders === 0) return;
  entry.holders -= 1;
  if (entry.holders > 0) return;
  const key = keyOf(textures.group, textures.tier);
  if (cache.get(key) === entry) cache.delete(key);
  textures.color.dispose();
  textures.normal?.dispose();
  textures.orm?.dispose();
}

/** Number of atlas loads currently cached (tests and diagnostics). */
export function cachedAtlasLoads(): number {
  return cache.size;
}
