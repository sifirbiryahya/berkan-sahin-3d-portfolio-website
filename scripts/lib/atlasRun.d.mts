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
  atlas: { group: string; tile?: number | undefined };
}

export interface AtlasRow {
  id: string;
  triangles: number;
  lowTriangles: number | null;
  kb: string;
  lowKb: string | null;
}

export function resolveInside(directory: string, uri: string): string;
export function atlasFileList(
  name: string,
  group: AtlasGroupJson,
): { file: string; map: "color" | "normal" | "orm"; size: number }[];
export function bakeAtlasGroups(options: {
  entries: readonly AtlasEntry[];
  config: AtlasConfigJson;
  sourceDir: string;
  outDir: string;
  check?: (file: string) => void;
}): Promise<{
  rows: AtlasRow[];
  atlases: { file: string; size: number; kb: string }[];
  written: Set<string>;
  failures: string[];
  totalBytes: number;
}>;
