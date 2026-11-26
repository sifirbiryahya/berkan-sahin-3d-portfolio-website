/** Types of `modelBake.mjs` (plain Node, JSDoc-typed) for the unit tests. */

export interface RawImage {
  width: number;
  height: number;
  channels: number;
  data: Uint8Array;
}

export interface BakedPart {
  name: string;
  positions: number[];
  normals: number[];
  /** Linear rgb, three numbers per vertex. */
  colors: number[];
  indices: number[];
}

export interface PartSpec {
  name: string;
  nodes?: string[];
  materials?: string[];
  colors?: string[];
  colorTolerance?: number;
}

export interface Remap {
  from: string;
  to: string;
  tolerance: number;
}

export interface BakeOptions {
  glb: Uint8Array;
  loadImage: (imageUri: string | null, imageIndex: number) => RawImage;
  scale: number;
  yawDeg: number;
  centerXZ: boolean;
  groundY: boolean;
  offset: readonly [number, number, number];
  gain: number;
  tint?: string | undefined;
  remap: readonly Remap[];
  recolor: Readonly<Record<string, string>>;
  parts: readonly PartSpec[];
}

export const BODY_PART: string;
export const COLOR_MATCH_TOLERANCE: number;
export function colorMatcher(
  partSpecs: readonly PartSpec[],
): (texel: [number, number, number]) => string | undefined;
export function partByColor(
  partSpecs: readonly PartSpec[],
  texel: [number, number, number],
): string | undefined;
export function srgbToLinear(value: number): number;
export function hexToLinear(hex: string): [number, number, number];
export function sampleTexture(image: RawImage, u: number, v: number): [number, number, number];
export function readGlb(bytes: Uint8Array): { json: Record<string, unknown>; bin: Uint8Array };

export function readAccessor(
  doc: { json: Record<string, unknown>; bin: Uint8Array },
  accessorIndex: number,
): { array: Float32Array | Uint32Array; count: number; size: number };
export function applyRemaps(
  texel: [number, number, number],
  remaps: readonly Remap[],
): [number, number, number];
export function bakeGlb(options: BakeOptions): BakedPart[];
export function triangleCount(parts: readonly BakedPart[]): number;
export function writeGlb(parts: readonly BakedPart[]): Buffer;
export function readBakedGlb(bytes: Uint8Array): BakedPart[];
export function imageUrisOf(bytes: Uint8Array): string[];
export function boundsOf(parts: readonly BakedPart[]): {
  min: [number, number, number];
  max: [number, number, number];
};
export function multiply(a: readonly number[], b: readonly number[]): number[];
export function placementMatrix(
  scale: number,
  yawDeg: number,
  offset?: readonly [number, number, number],
): number[];
export function assertTriangleCap(parts: readonly BakedPart[], maxTriangles: number): void;
export function withoutDegenerateTriangles(part: BakedPart): number[];
