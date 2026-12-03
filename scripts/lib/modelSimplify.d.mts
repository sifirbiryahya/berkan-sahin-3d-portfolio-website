/** Types of `modelSimplify.mjs` (plain Node, JSDoc-typed) for the unit tests. */
import type { BakedPart } from "./modelBake.mjs";

export const SIMPLIFY_NORMAL_WEIGHT: number;
export const SIMPLIFY_COLOR_WEIGHT: number;
export function weldPart(part: BakedPart): BakedPart;
export function triangleShares(counts: readonly number[], maxTriangles: number): number[];
export function simplifyBakedParts(
  parts: readonly BakedPart[],
  maxTriangles: number,
): Promise<BakedPart[]>;
