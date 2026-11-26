export const MODEL_ID_PATTERN: RegExp;
export const MODEL_PACK_PATTERN: RegExp;
export const MODEL_SOURCE_PATTERN: RegExp;

export interface ManifestEntry {
  id: string;
  pack: string;
  source: string;
  scale: number;
  yawDeg: number;
  centerXZ: boolean;
  groundY: boolean;
  offset: [number, number, number];
  gain: number;
  tint?: string;
  remap: { from: string; to: string; tolerance: number }[];
  recolor: Record<string, string>;
  parts: unknown[];
  material?: string;
  maxTriangles: number;
  lowTriangles?: number;
  atlas?: { group: string; tile?: number };
  licence: string;
}

export function parseModelsManifest(json: unknown): { defaults: object; models: ManifestEntry[] };
