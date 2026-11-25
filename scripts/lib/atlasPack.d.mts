import type { Placement } from "./atlasBake.mjs";

export interface TileImage {
  placement: Placement;
  file: string | null;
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
