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
  remap: { from: string; to: string; tolerance: number; material?: string }[];
  recolor: Record<string, string>;
  parts: unknown[];
  material?: string;
  maxTriangles: number;
  lowTriangles?: number;
  drop?: {
    materials?: string[];
    nodes?: string[];
    boxes?: { min: [number, number, number]; max: [number, number, number] }[];
  };
  lowDrop?: { materials?: string[]; nodes?: string[] };
  lowThicken?: { materials: string[]; byM: number };
  keepNodes?: string[];
  autoGlass: boolean;
  quantize: boolean;
  atlas?: {
    group: string;
    tile?: number;
    covers?: {
      material: string;
      rect: [number, number, number, number];
      color?: string;
      from?: [number, number];
    }[];
  };
  licence: string;
}

export function parseModelsManifest(json: unknown): { defaults: object; models: ManifestEntry[] };
