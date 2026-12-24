import type { Placement } from "./atlasBake.mjs";
import type { Remap } from "./modelBake.mjs";

export interface TileImage {
  placement: Placement;
  /** A file or its bytes; null: the tile is one colour. */
  file: string | Uint8Array | null;
  /** The colour of a tile without a picture (default: the fill). */
  color?: readonly [number, number, number];
}

export function scaledLayout(
  layout: { tile: number; padding: number },
  referenceSize: number,
  atlasSize: number,
): { tile: number; padding: number };
export function composeAtlas(options: {
  tiles: readonly TileImage[];
  layout: { tile: number; padding: number };
  referenceSize: number;
  atlasSize: number;
  fill: readonly [number, number, number];
}): Promise<Buffer>;
export function encodeWebp(raw: Buffer, size: number, quality: number): Promise<Buffer>;
export function recolorPicture(
  bytes: Uint8Array,
  edge: number,
  remaps: readonly Remap[],
): Promise<Buffer>;

export interface PictureCover {
  rect: readonly [number, number, number, number];
  color?: string;
  from?: readonly [number, number];
}

export function coverPicture(bytes: Uint8Array, covers: readonly PictureCover[]): Promise<Buffer>;
