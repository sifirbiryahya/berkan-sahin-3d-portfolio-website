import { QUALITY, type QualityTier } from "./quality";
import { TEXTURES } from "./materials";

/**
 * Render budgets of the 3D scene. Unit tests check the generated geometry against them, and the
 * dev stats overlay warns when the live renderer exceeds them. Plain data.
 */
export const BUDGET = {
  /** Draw calls for the main pass of the whole scene (the shadow pass adds roughly a quarter). */
  drawCalls: 120,
  /** Triangles in the whole scene. */
  triangles: 100_000,
  /** GPU memory for textures and the shadow map, including mip maps, in megabytes. */
  textureMegabytes: 24,
  /**
   * GPU memory of the composer's render targets (high tier only, docs/adr/0011) at the reference
   * canvas below; the estimate is `estimatePostFxMegabytes` (src/lib/postfx.ts). The targets exist
   * only while the visitor is on the square.
   */
  postFxMegabytes: 112,
  /** The canvas the post-processing estimate is taken at: a common laptop window at the tier's pixel ratio cap. */
  postFxReference: { width: 1440, height: 900, dpr: QUALITY.high.dprMax },
  /** Textures + shadow map + composer targets together on the high tier at that canvas. */
  highTierMegabytes: 136,
  /** Dynamic lights in the scene. */
  lights: 2,
  /**
   * A walkable room (docs/adr/0013), drawn instead of the square, never with it: the room's own
   * geometry (triangles, meshes), the draw calls of the whole room view (room, character, screen,
   * beam, markers) and its lights (sky light, the window's sun, a few lamps without shadows).
   */
  room: { triangles: 40_000, meshes: 24, drawCalls: 40, lights: 4 },
  /** One house, merged: triangles, meshes (= draw calls) and materials. */
  house: { triangles: 3000, meshes: 6, materials: 6 },
  /** Largest total size of the files in public/textures, in kilobytes. */
  textureFilesKilobytes: 1500,
  /** Compressed bytes the scene may cost on a cold load (chunk + textures), in megabytes. */
  initialPayloadMegabytes: 10,
} as const;

const BYTES_PER_PIXEL = 4;
/** A full mip chain adds a third of the base level. */
const MIP_CHAIN_FACTOR = 4 / 3;
const BYTES_PER_MEGABYTE = 1024 * 1024;

/**
 * GPU memory of the scene's textures and the shadow map under a quality tier, in megabytes
 * (uncompressed RGBA with mip maps; the shadow map is one depth value per texel, no mip maps).
 * Normal maps only count on tiers that use them. Render targets of the post-processing pass depend
 * on the canvas size: `BUDGET.postFxMegabytes` bounds their estimate at a reference canvas, and the
 * live value is measured by scripts/measure-scene-budget.mjs.
 */
export function estimateTextureMegabytes(tier: QualityTier): number {
  const settings = QUALITY[tier];
  let bytes = 0;
  for (const texture of Object.values(TEXTURES)) {
    const maps = "normal" in texture && settings.normalMaps ? 2 : 1;
    bytes +=
      maps * texture.pixels.width * texture.pixels.height * BYTES_PER_PIXEL * MIP_CHAIN_FACTOR;
  }
  bytes += settings.shadowMapSize ** 2 * BYTES_PER_PIXEL;
  return bytes / BYTES_PER_MEGABYTE;
}
