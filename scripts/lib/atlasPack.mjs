/**
 * The pixel work of the texture atlas bake (docs/adr/0022): every model's picture is resized to its
 * tile minus the padding, the picture's edge pixels are copied out into the padding (so a mip map
 * or a filter tap near the edge never reads the neighbour tile), and the tiles are composited into
 * one atlas, which is written as WebP. Uses the project's `sharp` dev dependency; the same input
 * and options always give the same bytes.
 */
import sharp from "sharp";

import { innerRect } from "./atlasBake.mjs";
import { applyRemaps, linearToSrgbByte, srgbToLinear } from "./modelBake.mjs";

const CHANNELS = 3;
const BYTE_MAX = 255;
const WEBP_EFFORT = 4;

/**
 * @typedef {object} TileImage
 * @property {import("./atlasBake.mjs").Placement} placement
 * @property {string | Uint8Array | null} file the picture to put in the tile, a file or its bytes (null: the tile is one colour)
 * @property {readonly [number, number, number]} [color] the colour of a tile without a picture (default `fill`)
 */

/**
 * The pixel size of a tile and its padding in an atlas of `atlasSize` pixels when the reference
 * atlas (the layout was made for) is `referenceSize` pixels. The scale must keep both whole.
 * @param {{ tile: number, padding: number }} layout reference pixels @param {number} referenceSize
 * @param {number} atlasSize
 */
export function scaledLayout(layout, referenceSize, atlasSize) {
  const scale = atlasSize / referenceSize;
  const tile = layout.tile * scale;
  const padding = layout.padding * scale;
  if (!Number.isInteger(tile) || !Number.isInteger(padding) || padding < 1 || tile <= 2 * padding) {
    throw new Error(
      `An atlas of ${atlasSize}px cannot keep the layout (tile ${layout.tile}px, padding ` +
        `${layout.padding}px at ${referenceSize}px) in whole pixels`,
    );
  }
  return { tile, padding };
}

/**
 * Composite the tiles into raw RGB pixels of an `atlasSize` x `atlasSize` atlas.
 * @param {object} options
 * @param {readonly TileImage[]} options.tiles
 * @param {{ tile: number, padding: number }} options.layout in pixels of the reference atlas
 * @param {number} options.referenceSize edge of the atlas the layout was made for
 * @param {number} options.atlasSize edge of the atlas to make (a smaller one scales the layout)
 * @param {readonly [number, number, number]} options.fill colour of the empty space and of tiles without a picture
 * @returns {Promise<Buffer>} atlasSize * atlasSize * 3 bytes
 */
export async function composeAtlas(options) {
  const { tiles, layout, referenceSize, atlasSize, fill } = options;
  const scaled = scaledLayout(layout, referenceSize, atlasSize);
  const composites = [];
  for (const { placement, file, color } of tiles) {
    const plain = color ?? fill;
    const rect = innerRect(placement, scaled.tile, scaled.padding);
    const size = placement.cells * scaled.tile;
    const left = placement.col * scaled.tile;
    const top = placement.row * scaled.tile;
    const picture = file
      ? sharp(file).removeAlpha().toColourspace("srgb").resize(rect.size, rect.size, {
          fit: "fill",
          kernel: "lanczos3",
        })
      : sharp({
          create: {
            width: rect.size,
            height: rect.size,
            channels: CHANNELS,
            background: { r: plain[0], g: plain[1], b: plain[2] },
          },
        });
    const padded = await picture
      .extend({
        top: scaled.padding,
        bottom: scaled.padding,
        left: scaled.padding,
        right: scaled.padding,
        extendWith: "copy",
      })
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (padded.info.width !== size || padded.info.height !== size) {
      throw new Error(`A tile came out ${padded.info.width}px wide, expected ${size}px`);
    }
    composites.push({
      input: padded.data,
      raw: { width: size, height: size, channels: padded.info.channels },
      left,
      top,
    });
  }
  return sharp({
    create: {
      width: atlasSize,
      height: atlasSize,
      channels: CHANNELS,
      background: { r: fill[0], g: fill[1], b: fill[2] },
    },
  })
    .composite(composites)
    .removeAlpha()
    .raw()
    .toBuffer();
}

/**
 * A rectangle of a source picture to paint over (`atlas.covers` of a manifest row): `rect` is
 * [left, top, right, bottom] in shares of the picture (0..1). It is filled with `color`, or with the
 * same size of the picture itself starting at `from` [left, top], so a pattern goes on.
 * @typedef {object} PictureCover
 * @property {readonly [number, number, number, number]} rect
 * @property {string} [color] "#rrggbb"
 * @property {readonly [number, number]} [from]
 */

/**
 * A picture with some of its rectangles painted over (a brand or an English word). Every copy is
 * taken from the picture as it was.
 * @param {Uint8Array} bytes @param {readonly PictureCover[]} covers
 * @returns {Promise<Buffer>} a PNG
 */
export async function coverPicture(bytes, covers) {
  const { data, info } = await sharp(bytes)
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = { width: info.width, height: info.height, channels: info.channels };
  const composites = [];
  for (const { rect, color, from } of covers) {
    const left = Math.round(rect[0] * info.width);
    const top = Math.round(rect[1] * info.height);
    const width = Math.round(rect[2] * info.width) - left;
    const height = Math.round(rect[3] * info.height) - top;
    if (from) {
      const sourceLeft = Math.round(from[0] * info.width);
      const sourceTop = Math.round(from[1] * info.height);
      if (sourceLeft + width > info.width || sourceTop + height > info.height) {
        throw new Error(`A cover copied from ${from.join(", ")} leaves the picture`);
      }
      const patch = await sharp(data, { raw })
        .extract({ left: sourceLeft, top: sourceTop, width, height })
        .png()
        .toBuffer();
      composites.push({ input: patch, left, top });
    } else {
      if (!color) throw new Error("A cover needs a color or a place to copy from");
      composites.push({
        input: { create: { width, height, channels: CHANNELS, background: color } },
        left,
        top,
      });
    }
  }
  return sharp(data, { raw }).composite(composites).removeAlpha().png().toBuffer();
}

/**
 * A picture with some of its colours swapped (`remap` of the manifest row, as in the vertex-colour
 * bake), made `edge` pixels wide and high first: no pixel is recoloured that the atlas does not keep.
 * @param {Uint8Array} bytes @param {number} edge @param {readonly any[]} remaps
 * @returns {Promise<Buffer>} a PNG
 */
export async function recolorPicture(bytes, edge, remaps) {
  const { data, info } = await sharp(bytes)
    .removeAlpha()
    .toColourspace("srgb")
    .resize(edge, edge, { fit: "fill", kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i + 2 < data.length; i += info.channels) {
    const texel = [0, 1, 2].map((c) => srgbToLinear(data[i + c] / BYTE_MAX));
    applyRemaps(texel, remaps).forEach((value, c) => {
      data[i + c] = linearToSrgbByte(value);
    });
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .png()
    .toBuffer();
}

/**
 * Encode raw RGB pixels as lossy WebP with fixed options (deterministic).
 * @param {Buffer} raw @param {number} size edge in pixels @param {number} quality 1..100
 * @returns {Promise<Buffer>}
 */
export function encodeWebp(raw, size, quality) {
  return sharp(raw, { raw: { width: size, height: size, channels: CHANNELS } })
    .webp({ quality, effort: WEBP_EFFORT, smartSubsample: false, nearLossless: false })
    .toBuffer();
}
