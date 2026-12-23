/** Types of `glbSimplify.mjs` (plain Node, JSDoc-typed) for the unit tests. */
import type { TiledPart } from "./glbAtlas.mjs";

export function tileShares(counts: readonly number[], target: number): number[];
export function weldTiled(part: TiledPart): TiledPart;
export function simplifyTiled(source: TiledPart, targetTriangles: number): Promise<TiledPart>;
