import type { DropSpec, Remap } from "./modelBake.mjs";

export interface AtlasGroupSizes {
  color: number;
  normal: number;
  orm: number;
}

export interface AtlasGroupJson {
  tile: number;
  padding: number;
  sizes: Record<"low" | "medium" | "high", AtlasGroupSizes>;
}

export interface AtlasConfigJson {
  fill: Record<"color" | "normal" | "orm", [number, number, number]>;
  quality: Record<"color" | "normal" | "orm", number>;
  groups: Record<string, AtlasGroupJson>;
}

export interface AtlasEntry {
  id: string;
  pack: string;
  source: string;
  scale: number;
  yawDeg: number;
  centerXZ: boolean;
  groundY: boolean;
  offset: [number, number, number];
  maxTriangles: number;
  lowTriangles?: number | undefined;
  atlas: {
    group: string;
    tile?: number | undefined;
    tiles?: Record<string, number> | undefined;
  };
  recolor?: Record<string, string> | undefined;
  remap?: Remap[] | undefined;
  drop?: DropSpec | undefined;
  keepNodes?: string[] | undefined;
  lowDrop?: { nodes?: string[]; materials?: string[] } | undefined;
  quantize?: boolean | undefined;
}

export interface AtlasRow {
  id: string;
  triangles: number;
  lowTriangles: number | null;
  kb: string;
  lowKb: string | null;
  size: { width: number; height: number; depth: number };
  /** Triangles that span more than one repeat of their picture (their corners were clamped). */
  clamped: number;
}

export function resolveInside(directory: string, uri: string): string;
export function atlasFileList(
  name: string,
  group: AtlasGroupJson,
): { file: string; map: "color" | "normal" | "orm"; size: number }[];
export function assertCoversUsed(
  covers: readonly { material: string }[],
  tiles: readonly { image: number | null; material: string }[],
): void;
export function bakeAtlasGroups(options: {
  entries: readonly AtlasEntry[];
  config: AtlasConfigJson;
  sourceDir: string;
  outDir: string;
  check?: (file: string, entry: AtlasEntry, glb: Uint8Array | null) => void;
}): Promise<{
  rows: AtlasRow[];
  atlases: { file: string; size: number; kb: string }[];
  written: Set<string>;
  failures: string[];
  totalBytes: number;
}>;
