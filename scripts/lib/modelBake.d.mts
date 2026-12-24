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

export interface Box {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

export interface PartSpec {
  name: string;
  nodes?: string[];
  materials?: string[];
  colors?: string[];
  colorTolerance?: number;
  box?: Box;
  pieces?: [number, number, number][];
}

export interface DropSpec {
  materials?: string[];
  nodes?: string[];
  boxes?: Box[];
  pieces?: [number, number, number][];
}

export interface BakeStats {
  skippedPrimitives?: number;
  droppedTriangles?: number;
  sourceTriangles?: number;
}

export interface Remap {
  from: string;
  to: string;
  tolerance: number;
  mode?: "multiply" | "shade";
}

export interface ImageSource {
  index: number;
  uri?: string;
  bytes?: Uint8Array;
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
  drop?: DropSpec | undefined;
  keepNodes?: readonly string[] | undefined;
  /** Thin parts made thicker (`lowThicken` of a row). */
  thicken?: { materials: readonly string[]; byM: number } | undefined;
  autoGlass?: boolean | undefined;
  stats?: BakeStats | undefined;
  minDoubledArea?: number | undefined;
}

export function thickenPositions(
  positions: ArrayLike<number>,
  normals: ArrayLike<number>,
  byM: number,
): Float64Array;

export const BODY_PART: string;
export const FINE_PART: string;
export const GLASS_PART: string;
export const GLASS_MAX_ALPHA: number;
export const INVISIBLE_ALPHA: number;
export const ZERO_AREA: number;
export const WRAP_REPEAT: number;
export const WRAP_CLAMP: number;
export const WRAP_MIRROR: number;
export const COLOR_MATCH_TOLERANCE: number;
export function colorMatcher(
  partSpecs: readonly PartSpec[],
): (texel: [number, number, number]) => string | undefined;
export function partByColor(
  partSpecs: readonly PartSpec[],
  texel: [number, number, number],
): string | undefined;
export function srgbToLinear(value: number): number;
export function linearToSrgbByte(value: number): number;
export function hexToLinear(hex: string): [number, number, number];
export function sampleTexture(
  image: RawImage,
  u: number,
  v: number,
  wrapS?: number,
  wrapT?: number,
): [number, number, number];
export function sampleAlpha(
  image: RawImage,
  u: number,
  v: number,
  wrapS?: number,
  wrapT?: number,
): number;
export function textureTransformOf(
  reference: unknown,
): ((u: number, v: number) => [number, number]) | null;
export function insideBox(box: Box, x: number, y: number, z: number): boolean;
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
export function bakeWithoutFine(
  options: BakeOptions,
  lowDrop: { nodes?: readonly string[]; materials?: readonly string[] },
): BakedPart[];
export function triangleCount(parts: readonly BakedPart[]): number;
export function writeGlb(parts: readonly BakedPart[], options?: { quantize?: boolean }): Buffer;
export function quantizeVec3(data: readonly number[], signed: boolean): Int8Array | Uint8Array;
export function compactPart(part: BakedPart): BakedPart;
export function readBakedGlb(bytes: Uint8Array): BakedPart[];
export function imageUrisOf(bytes: Uint8Array): string[];
export function imageSourcesOf(bytes: Uint8Array): ImageSource[];
export function glbCredits(
  bytes: Uint8Array,
): { title: string; author: string; license: string; source: string } | null;
export function splitAuthor(author: string): { name: string; url: string | null };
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
export function withoutDegenerateTriangles(part: BakedPart, minDoubledArea?: number): number[];
export function collectPrimitives(
  doc: { json: Record<string, unknown> },
  partSpecs: readonly PartSpec[],
  filter?: {
    keepNodes?: readonly string[];
    dropNodes?: readonly string[];
    dropMaterials?: readonly string[];
    skipNonTriangles?: boolean;
    stats?: BakeStats;
  },
): { part: string; node: string; materialName?: string }[];
