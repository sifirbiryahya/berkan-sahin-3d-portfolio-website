/** Types of `atlasBake.mjs`, `atlasPack.mjs` and `atlasRun.mjs` (plain Node, JSDoc-typed) for the unit tests. */

export interface AtlasPart {
  name: string;
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

export interface TextureUris {
  color: string | null;
  normal: string | null;
  orm: string | null;
}

export interface Placement {
  id: string;
  col: number;
  row: number;
  cells: number;
}

export interface TileRect {
  x: number;
  y: number;
  size: number;
}

export interface BakeAtlasModelOptions {
  name: string;
  gltf: Record<string, unknown>;
  bin: Uint8Array;
  scale: number;
  yawDeg: number;
  centerXZ: boolean;
  groundY: boolean;
  offset: readonly [number, number, number];
}

export const UV_EPSILON: number;
export function atlasTriangleCount(part: { indices: readonly number[] }): number;
export function bakeAtlasModel(options: BakeAtlasModelOptions): {
  part: AtlasPart;
  textures: TextureUris;
};
export function assertUvsInRange(part: AtlasPart, name: string): void;
export function simplifyPart(part: AtlasPart, targetTriangles: number): Promise<AtlasPart>;
export function placeTiles(
  tiles: readonly { id: string; cells: number }[],
  gridCells: number,
): Placement[];
export function innerRect(placement: Placement, tile: number, padding: number): TileRect;
export function remapUvs(uvs: readonly number[], rect: TileRect, atlasSize: number): number[];
export function writeAtlasGlb(part: AtlasPart, options?: { quantize?: boolean }): Buffer;
export function readAtlasGlb(bytes: Uint8Array): AtlasPart;
