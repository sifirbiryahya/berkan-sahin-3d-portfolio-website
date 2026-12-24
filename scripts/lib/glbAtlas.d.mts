/** Types of `glbAtlas.mjs` (plain Node, JSDoc-typed) for the unit tests. */
import type { DropSpec } from "./modelBake.mjs";

export interface TiledPart {
  name: string;
  positions: number[];
  normals: number[];
  /** 0..1 inside the tile of the vertex. */
  uvs: number[];
  tileIndex: number[];
  indices: number[];
}

export interface TileSource {
  key: string;
  image: number | null;
  color: readonly [number, number, number] | null;
  material: string | undefined;
}

export interface BakeGlbAtlasOptions {
  name: string;
  source: string;
  glb: Uint8Array;
  scale: number;
  yawDeg: number;
  centerXZ: boolean;
  groundY: boolean;
  offset: readonly [number, number, number];
  recolor?: Readonly<Record<string, string>>;
  ownPictures?: Readonly<Record<string, string>>;
  drop?: DropSpec;
  keepNodes?: readonly string[];
  lowDrop?: { nodes?: readonly string[]; materials?: readonly string[] };
}

export const UV_OVERSHOOT: number;
export function bakeGlbAtlasModel(options: BakeGlbAtlasOptions): {
  part: TiledPart;
  /** The part without what `lowDrop` names (the same as `part` when it names nothing). */
  lowPart: TiledPart;
  tiles: TileSource[];
  clampedTriangles: number;
};
export function compactTiled(part: TiledPart): TiledPart;
export function placeTileUvs(
  part: Pick<TiledPart, "uvs" | "tileIndex">,
  rects: readonly ({ x: number; y: number; size: number } | undefined)[],
  atlasSize: number,
): number[];
