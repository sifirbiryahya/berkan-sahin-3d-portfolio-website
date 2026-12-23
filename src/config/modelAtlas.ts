import { z } from "@/lib/zod";

import atlasJson from "./modelAtlas.json";
import { QUALITY, type QualityTier } from "./quality";

/**
 * Texture atlases of the PBR models (docs/adr/0022). `modelAtlas.json` is the single source of data:
 * `scripts/bake-models.mjs` reads the JSON to pack the textures of every model of an atlas group into
 * three pictures (colour, normal, orm) under `public/models/atlas/`, and the scene reads it through
 * the schema below to know which files to load per quality tier and what they cost in memory.
 *
 * Every picture of a group shares one layout, so a model's UVs fit the colour atlas of any size: the
 * layout is made for the largest colour atlas (the reference) and the smaller ones scale it.
 */

const BYTES_PER_PIXEL = 4;
/** A full mip chain adds a third of the base level. */
const MIP_CHAIN_FACTOR = 4 / 3;
const BYTES_PER_MEGABYTE = 1024 * 1024;

/** The three pictures of an atlas: colour (sRGB), normal map and orm (occlusion, roughness, metalness). */
export const ATLAS_MAPS = ["color", "normal", "orm"] as const;
export type AtlasMap = (typeof ATLAS_MAPS)[number];

const pixels = z.number().int().nonnegative();
const rgb = z.tuple([
  z.number().int().min(0).max(255),
  z.number().int().min(0).max(255),
  z.number().int().min(0).max(255),
]);
const tierSizes = z.object({
  /** Edge of the colour atlas in pixels. */
  color: pixels.positive(),
  /** Edge of the normal atlas; 0 = the tier has none. */
  normal: pixels,
  /** Edge of the orm atlas; 0 = the group has none (a colour-only atlas, docs/adr/0024). */
  orm: pixels,
});

const groupSchema = z.object({
  /** Edge of one cell of the layout, in pixels of the reference (largest colour) atlas. */
  tile: pixels.positive(),
  /** Pixels around every tile's picture that copy its edge (reference atlas pixels). */
  padding: pixels.positive(),
  sizes: z.object({ low: tierSizes, medium: tierSizes, high: tierSizes }),
});

const atlasSchema = z.object({
  /** Colour of the unused space and of a model without that picture, per map (rgb 0..255). */
  fill: z.object({ color: rgb, normal: rgb, orm: rgb }),
  /** WebP quality (1..100) per map. */
  quality: z.object({
    color: z.number().int().min(1).max(100),
    normal: z.number().int().min(1).max(100),
    orm: z.number().int().min(1).max(100),
  }),
  groups: z.record(z.string().regex(/^[a-z0-9-]+$/), groupSchema),
});

export type AtlasGroupConfig = z.infer<typeof groupSchema>;

function parseAtlasConfig() {
  const config = atlasSchema.parse(atlasJson);
  for (const [name, group] of Object.entries(config.groups)) {
    const { low, medium, high } = group.sizes;
    // The files are shared between tiers: colour of medium and high, normal and orm of every tier.
    if (medium.color !== high.color)
      throw new Error(`Atlas "${name}": medium and high colour differ`);
    if (medium.normal !== high.normal)
      throw new Error(`Atlas "${name}": medium and high normal differ`);
    if (medium.orm !== high.orm || low.orm !== medium.orm) {
      throw new Error(`Atlas "${name}": the orm atlas has one size on every tier`);
    }
    if (low.normal !== 0 && low.normal !== medium.normal) {
      throw new Error(`Atlas "${name}": the normal atlas has one size`);
    }
    if (group.padding * 2 >= group.tile) throw new Error(`Atlas "${name}": padding is too large`);
    const reference = referenceSizeOf(group);
    if (reference % group.tile !== 0)
      throw new Error(`Atlas "${name}": tile does not divide the atlas`);
  }
  return config;
}

/** The size the layout of a group is made for: its largest colour atlas. */
export function referenceSizeOf(group: AtlasGroupConfig): number {
  return Math.max(group.sizes.low.color, group.sizes.medium.color, group.sizes.high.color);
}

export const MODEL_ATLAS = parseAtlasConfig();

/** The atlas group of a name from the manifest, or undefined. */
export function atlasGroup(name: string): AtlasGroupConfig | undefined {
  return MODEL_ATLAS.groups[name];
}

/** The public URLs of an atlas group's pictures for a quality tier; `normal` is null on tiers without one. */
export function atlasUrls(
  group: string,
  tier: QualityTier,
): { color: string; normal: string | null; orm: string | null } {
  const config = atlasGroup(group);
  if (!config) throw new Error(`Unknown atlas group "${group}"`);
  const sizes = config.sizes[tier];
  const lowColor = sizes.color !== config.sizes.high.color;
  return {
    color: `/models/atlas/${group}-color${lowColor ? ".low" : ""}.webp`,
    normal:
      sizes.normal > 0 && QUALITY[tier].normalMaps ? `/models/atlas/${group}-normal.webp` : null,
    orm: sizes.orm > 0 ? `/models/atlas/${group}-orm.webp` : null,
  };
}

/** File names (below `public/models/atlas/`) the bake writes for a group, with the edge of each picture. */
export function atlasFiles(
  group: string,
): readonly { file: string; map: AtlasMap; size: number }[] {
  const config = atlasGroup(group);
  if (!config) throw new Error(`Unknown atlas group "${group}"`);
  const { low, medium } = config.sizes;
  const files: { file: string; map: AtlasMap; size: number }[] = [
    { file: `${group}-color.webp`, map: "color", size: medium.color },
  ];
  if (medium.orm > 0) files.push({ file: `${group}-orm.webp`, map: "orm", size: medium.orm });
  if (medium.normal > 0) {
    files.push({ file: `${group}-normal.webp`, map: "normal", size: medium.normal });
  }
  if (low.color !== medium.color) {
    files.push({ file: `${group}-color.low.webp`, map: "color", size: low.color });
  }
  return files;
}

/**
 * GPU memory of the atlas pictures a quality tier loads, in megabytes (uncompressed RGBA with mip
 * maps, how the GPU holds them), for every group or only the ones named.
 */
export function estimateAtlasMegabytes(tier: QualityTier, groups?: readonly string[]): number {
  let bytes = 0;
  for (const [name, config] of Object.entries(MODEL_ATLAS.groups)) {
    if (groups && !groups.includes(name)) continue;
    const sizes = config.sizes[tier];
    const normal = QUALITY[tier].normalMaps ? sizes.normal : 0;
    for (const edge of [sizes.color, normal, sizes.orm]) {
      bytes += edge ** 2 * BYTES_PER_PIXEL * MIP_CHAIN_FACTOR;
    }
  }
  return bytes / BYTES_PER_MEGABYTE;
}

/**
 * GPU memory of the atlas pictures of the biggest group, in megabytes: a room view holds the
 * pictures of its own room only (every room has a group of its own), so this is the most a room
 * view can hold.
 */
export function estimateLargestAtlasMegabytes(tier: QualityTier): number {
  return Math.max(
    0,
    ...Object.keys(MODEL_ATLAS.groups).map((name) => estimateAtlasMegabytes(tier, [name])),
  );
}
