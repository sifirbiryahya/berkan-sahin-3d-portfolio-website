import { ROOM_LIGHT, ROOM_WINDOW_VIEW } from "./interiorRooms";
import { ENVIRONMENT, pmremTargetSize } from "./lighting";
import { QUALITY, type QualityTier } from "./quality";
import { TEXTURES } from "./materials";
import { ROOM_FEED, ROOM_SCREEN } from "./roomScreen";

/**
 * Render budgets of the 3D scene. Unit tests check the generated geometry against them, and the
 * dev stats overlay warns when the live renderer exceeds them. Plain data.
 */
export const BUDGET = {
  /**
   * Draw calls for the main pass of the whole scene (the shadow pass adds roughly a quarter), per
   * quality tier: phones (`low`) at most 120, desktops (`medium`, `high`) at most 200 (the owner's
   * rule of 2026-11-20, CLAUDE.md). The limit is never lifted; tests and
   * scripts/measure-scene-budget.mjs (which mirrors these numbers) hold it. `budgetDrawCalls` picks the tier's.
   */
  drawCalls: { low: 120, medium: 200, high: 200 },
  /**
   * Triangles in the whole scene. 160k since the roses are built petal by petal (docs/adr/0017);
   * the low tier builds half the optional vegetation.
   */
  triangles: 160_000,
  /** GPU memory for textures and the shadow map, including mip maps, in megabytes. */
  textureMegabytes: 40,
  /**
   * GPU memory of the composer's render targets (high tier only, docs/adr/0011) at the reference
   * canvas below; the estimate is `estimatePostFxMegabytes` (src/lib/postfx.ts). The targets exist
   * only while the visitor is on the square.
   */
  postFxMegabytes: 112,
  /** The canvas the post-processing estimate is taken at: a common laptop window at the tier's pixel ratio cap. */
  postFxReference: { width: 1440, height: 900, dpr: QUALITY.high.dprMax },
  /** Textures + shadow map + composer targets together on the high tier at that canvas. */
  highTierMegabytes: 152,
  /** Dynamic lights in the scene. */
  lights: 2,
  /**
   * A walkable room (docs/adr/0013), drawn instead of the square, never with it: the room's own
   * geometry (triangles, meshes), the draw calls of the whole room view (room, character, screen,
   * beam, markers) and its lights (sky light, the window's sun, a few lamps without shadows).
   * `textureMegabytes` is the whole room view: the scene's textures stay resident (the square is
   * hidden, not torn down), plus the projection's picture, the room's sun shadow (docs/adr/0014)
   * and the window's view (docs/adr/0017).
   */
  room: { triangles: 40_000, meshes: 24, drawCalls: 40, lights: 4, textureMegabytes: 60 },
  /** One house, merged: triangles, meshes (= draw calls) and materials. */
  house: { triangles: 4000, meshes: 6, materials: 6 },
  /** Largest total size of the files in public/textures, in kilobytes. */
  textureFilesKilobytes: 1500,
  /** Compressed bytes the scene may cost on a cold load (chunk + textures), in megabytes. */
  initialPayloadMegabytes: 10,
} as const;

/** The draw call limit of a quality tier (`BUDGET.drawCalls`). */
export function budgetDrawCalls(tier: QualityTier): number {
  return BUDGET.drawCalls[tier];
}

const BYTES_PER_PIXEL = 4;
const HALF_FLOAT_RGBA_BYTES = 8;
const CUBE_FACES = 6;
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
  // The image-based light (docs/adr/0017): the square's and the room's PMREMs (half-float, the
  // same size) and the stand-in the scene loads with (bytes).
  const cube = ENVIRONMENT.size[tier];
  bytes += 2 * pmremBytes(cube) + (pmremBytes(cube) / HALF_FLOAT_RGBA_BYTES) * BYTES_PER_PIXEL;
  return bytes / BYTES_PER_MEGABYTE;
}

/** three's PMREM of a cube edge (`pmremTargetSize`), half-float. */
function pmremBytes(cubeSize: number): number {
  const { width, height } = pmremTargetSize(cubeSize);
  return width * height * HALF_FLOAT_RGBA_BYTES;
}

/**
 * GPU memory of the room view under a quality tier, in megabytes: the scene's textures (resident
 * while the square is hidden), the projection's picture (RGBA with mip maps) and, where the tier
 * draws shadows, the room's sun shadow map (docs/adr/0014) and the cube map of the window's
 * view (docs/adr/0017). The posts room's picture is the feed's
 * window, as tall as its picture however long the feed (docs/adr/0015); the covers it is drawn
 * from are decoded in the page's memory, not the GPU's.
 */
export function estimateRoomTextureMegabytes(
  tier: QualityTier,
  picture: "document" | "feed" = "document",
): number {
  const width = (picture === "feed" ? ROOM_FEED : ROOM_SCREEN).textureWidth[tier];
  // A document's picture takes its screen's shape: the narrowest one is the largest texture.
  const height = Math.round(
    width / (picture === "feed" ? ROOM_FEED.aspect : ROOM_SCREEN.minAspect),
  );
  let bytes = width * height * BYTES_PER_PIXEL * MIP_CHAIN_FACTOR;
  if (QUALITY[tier].shadowMapSize > 0) bytes += ROOM_LIGHT.shadow.mapSize ** 2 * BYTES_PER_PIXEL;
  // The real view out of the window (docs/adr/0017): a half-float cube map without mip maps.
  bytes += ROOM_WINDOW_VIEW.size[tier] ** 2 * CUBE_FACES * HALF_FLOAT_RGBA_BYTES;
  return estimateTextureMegabytes(tier) + bytes / BYTES_PER_MEGABYTE;
}
