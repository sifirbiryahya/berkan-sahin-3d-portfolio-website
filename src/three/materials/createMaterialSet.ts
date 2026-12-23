import {
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Material,
  type ShaderMaterial,
  type Texture,
} from "three";

import {
  FLAT_ROUGHNESS,
  FOLIAGE_ROUGHNESS,
  MATERIAL_GAIN,
  METAL,
  MIRROR,
  PETAL_ROUGHNESS,
} from "@/config/builders";
import { TEXTURES, type TextureName } from "@/config/materials";
import { CLOUDS } from "@/config/sky";

import { createNightPoolMaterial } from "./nightPool";
import { SURFACE_TEXTURE, type SurfaceName } from "./surfaces";

export interface TextureMaps {
  color: Texture;
  /** Only present when normal maps are on for the quality tier. */
  normal?: Texture;
}

export type LoadedTextures = Partial<Record<TextureName, TextureMaps>>;

/**
 * The shared materials of the scene. Every builder takes this set and never creates a material of
 * its own, so the whole world uses a handful of material instances. All of them read vertex
 * colours (tints, jitter, gradients are baked into the geometry).
 */
export interface MaterialSet {
  paving: MeshStandardMaterial;
  roof: MeshStandardMaterial;
  rock: MeshStandardMaterial;
  plaster: MeshStandardMaterial;
  planks: MeshStandardMaterial;
  stone: MeshStandardMaterial;
  timber: MeshStandardMaterial;
  /** Warm emissive glass: windows and lanterns (unlit, so it needs no light). */
  glass: MeshBasicMaterial;
  /** Leafy lumps, cones and tufts: faceted shading. */
  foliage: MeshStandardMaterial;
  /** The roses' stems and thin leaves: smooth, both sides drawn. */
  leaf: MeshStandardMaterial;
  /** Tree crowns: smooth closed masses (docs/adr/0017). */
  canopy: MeshStandardMaterial;
  /** Rose petals and other flower heads: thin, so both sides are drawn; a little satin. */
  petal: MeshStandardMaterial;
  /** Brushed steel and chrome (the gym's bars, handles and cables): metallic, lit by the environment. */
  metal: MeshStandardMaterial;
  /** A satin steel panel with a hint of the environment (the gym's mirror). */
  mirror: MeshStandardMaterial;
  /** Plain vertex colours (sails, water, far land). */
  flat: MeshStandardMaterial;
  /**
   * The sand of the beach and the gym's floor: the same plain vertex colours as `flat`, but a material
   * of its own, so the night tint of the sand (`nightSurfaces`) reaches nothing else.
   */
  sand: MeshStandardMaterial;
  /** Unlit vertex colours, still fogged (mountains). */
  backdrop: MeshBasicMaterial;
  /** Unlit, fogged vertex colours, brightened to survive the fog (clouds). */
  cloud: MeshBasicMaterial;
  /**
   * Unlit vertex colours, the same by day and by night: what hangs in its own lamplight in the shade
   * of an awning (the balloon game's balloons; their form is painted into the vertex colours).
   */
  lamplit: MeshBasicMaterial;
  /** The night light pools of the districts (additive, hidden by day: `updateNightPool`). */
  nightPool: ShaderMaterial;
}

function surfaceMaterial(
  name: SurfaceName,
  textures: LoadedTextures,
  gain: number,
): MeshStandardMaterial {
  const textureName = SURFACE_TEXTURE[name];
  const maps = textures[textureName];
  const material = new MeshStandardMaterial({
    name,
    vertexColors: true,
    roughness: TEXTURES[textureName].roughness,
    metalness: 0,
    map: maps?.color ?? null,
    normalMap: maps?.normal ?? null,
  });
  material.color.setScalar(gain);
  return material;
}

function cloudMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ name: "cloud", vertexColors: true });
  material.color.setScalar(CLOUDS.gain);
  return material;
}

/**
 * Build the material set. `textures` holds what has been loaded; a surface without a texture (or
 * without a normal map) is simply untextured, so the same function serves the low tier and
 * headless tests. Textures are owned by the caller (the resource provider), not by the set.
 */
export function createMaterialSet(textures: LoadedTextures = {}): MaterialSet {
  const surface = (name: SurfaceName) => surfaceMaterial(name, textures, MATERIAL_GAIN[name]);

  return {
    paving: surface("paving"),
    roof: surface("roof"),
    rock: surface("rock"),
    plaster: surface("plaster"),
    planks: surface("planks"),
    stone: surface("stone"),
    timber: surface("timber"),
    glass: new MeshBasicMaterial({ name: "glass", vertexColors: true }),
    foliage: new MeshStandardMaterial({
      name: "foliage",
      vertexColors: true,
      flatShading: true,
      roughness: FLAT_ROUGHNESS,
      metalness: 0,
    }),
    leaf: new MeshStandardMaterial({
      name: "leaf",
      vertexColors: true,
      roughness: FOLIAGE_ROUGHNESS,
      metalness: 0,
      side: DoubleSide,
    }),
    canopy: new MeshStandardMaterial({
      name: "canopy",
      vertexColors: true,
      roughness: FOLIAGE_ROUGHNESS,
      metalness: 0,
    }),
    petal: new MeshStandardMaterial({
      name: "petal",
      vertexColors: true,
      roughness: PETAL_ROUGHNESS,
      metalness: 0,
      side: DoubleSide,
    }),
    metal: new MeshStandardMaterial({
      name: "metal",
      vertexColors: true,
      roughness: METAL.roughness,
      metalness: METAL.metalness,
    }),
    mirror: new MeshStandardMaterial({
      name: "mirror",
      vertexColors: true,
      roughness: MIRROR.roughness,
      metalness: MIRROR.metalness,
    }),
    flat: new MeshStandardMaterial({
      name: "flat",
      vertexColors: true,
      roughness: FLAT_ROUGHNESS,
      metalness: 0,
    }),
    sand: new MeshStandardMaterial({
      name: "sand",
      vertexColors: true,
      roughness: FLAT_ROUGHNESS,
      metalness: 0,
    }),
    backdrop: new MeshBasicMaterial({ name: "backdrop", vertexColors: true }),
    cloud: cloudMaterial(),
    lamplit: new MeshBasicMaterial({ name: "lamplit", vertexColors: true }),
    nightPool: createNightPoolMaterial(),
  };
}

/** Untextured set for headless tests (there is no `Image` in node) and the lowest quality. */
export function createFlatMaterialSet(): MaterialSet {
  return createMaterialSet({});
}

/** Key of the bloom gain on the glass material's `userData` (set while the composer runs). */
const GLASS_BLOOM_GAIN = "bloomGain";

/**
 * The glass's extra brightness for the bloom pass (1 without it). The composer sets it; whoever
 * writes the glass colour (the time of day) multiplies it in, so neither undoes the other.
 */
export function glassBloomGain(set: MaterialSet): number {
  const gain: unknown = set.glass.userData[GLASS_BLOOM_GAIN];
  return typeof gain === "number" ? gain : 1;
}

export function setGlassBloomGain(set: MaterialSet, gain: number): void {
  set.glass.userData[GLASS_BLOOM_GAIN] = gain;
}

export function allMaterials(set: MaterialSet): Material[] {
  return Object.values(set);
}

/** Dispose the materials (not the textures: the loader that created them owns those). */
export function disposeMaterialSet(set: MaterialSet): void {
  for (const material of allMaterials(set)) material.dispose();
}
