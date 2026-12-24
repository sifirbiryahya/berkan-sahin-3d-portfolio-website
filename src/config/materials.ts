/**
 * Textures of the scene (CC0 packs from ambientCG, processed by scripts/build-textures.mjs; see
 * public/textures/LICENSES.md). Plain data. `tileSizeM` is how many metres of surface one
 * repetition of the texture covers along its width (the height follows the picture's aspect), so
 * the surface scale is the same on every object; `src/three` bakes it into the UV coordinates.
 */
export interface TextureSet {
  color: string;
  /** OpenGL-convention normal map, when the material has one. */
  normal?: string;
  tileSizeM: number;
  /** Picture size in pixels (the colour and the normal map share it); a test checks it against the files. */
  pixels: { width: number; height: number };
  /** Picture width divided by height; 1 (square) when absent. */
  aspect?: number;
  /** Constant roughness (there is no roughness map). */
  roughness: number;
  /** The average colour of the colour picture (sRGB): what a plain mesh takes to match the surface. */
  meanColor: string;
}

export const TEXTURES = {
  /** Cobblestones: the plaza. The picture is 2:1. */
  paving: {
    color: "/textures/paving-color.webp",
    normal: "/textures/paving-normal.webp",
    tileSizeM: 5,
    pixels: { width: 1024, height: 512 },
    aspect: 2,
    roughness: 0.92,
    meanColor: "#7c725d",
  },
  /** Terracotta roof tiles. */
  roof: {
    color: "/textures/roof-color.webp",
    normal: "/textures/roof-normal.webp",
    tileSizeM: 4,
    pixels: { width: 512, height: 512 },
    roughness: 0.82,
    meanColor: "#90563f",
  },
  /** Dark rock: quay, mole, castle island base. */
  rock: {
    color: "/textures/rock-color.webp",
    normal: "/textures/rock-normal.webp",
    tileSizeM: 4,
    pixels: { width: 512, height: 512 },
    roughness: 0.95,
    meanColor: "#514f47",
  },
  /** Plaster for the house walls (light grey: tinted per house with vertex colours). */
  plaster: {
    color: "/textures/plaster-color.webp",
    tileSizeM: 4,
    pixels: { width: 512, height: 512 },
    roughness: 0.9,
    meanColor: "#d7d3d0",
  },
  /** Planks: timber, doors, shutters, pier. */
  planks: {
    color: "/textures/planks-color.webp",
    tileSizeM: 4,
    pixels: { width: 512, height: 512 },
    roughness: 0.78,
    meanColor: "#503e2e",
  },
} as const satisfies Record<string, TextureSet>;

export type TextureName = keyof typeof TEXTURES;
