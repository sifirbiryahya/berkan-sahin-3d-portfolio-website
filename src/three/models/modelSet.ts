import { Box3, Mesh, type BufferGeometry, type MeshStandardMaterial, type Object3D } from "three";

import { MODEL_BODY_PART, modelEntry, type ModelMaterial } from "@/config/models";

import { floatAttributes, paint, prepare } from "../geometry/attributes";
import { mergeOrThrow } from "../geometry/merge";

import { createAtlasMaterial } from "./atlasMaterial";
import { releaseAtlasTextures, type AtlasTextures } from "./atlasTextures";

/** The vertex colour of an atlas model: white, so the merged mesh needs no special case. */
const ATLAS_VERTEX_COLOR = "#ffffff";

/** One loaded model: its parts by name, each an indexed geometry of position, normal and colour. */
export type ModelSource = ReadonlyMap<string, BufferGeometry>;

/**
 * The baked models a world build can draw (docs/adr/0021). Builders take it like the `MaterialSet`
 * and ask `has(id)` first: a model that failed to load is simply missing, and the builder draws the
 * procedural version of the object instead.
 */
export interface ModelSet {
  has: (id: string) => boolean;
  /**
   * A fresh geometry of the model, ready to merge into an existing material mesh: not indexed, with
   * exactly position, normal, uv and colour (the rule of `geometry/attributes` `prepare`). A
   * vertex-colour model has zero UVs; an atlas model (docs/adr/0022) has its real UVs and a white
   * colour, and merges into a batch of `atlasMaterial(group)`. Without `part` it holds every part.
   * The caller owns it (merging disposes it).
   */
  geometryOf: (id: string, part?: string) => BufferGeometry;
  /** The bounding box of the whole model (all parts), as baked: standing on y = 0 unless the manifest says otherwise. */
  boundsOf: (id: string) => Box3;
  /** The part names of a model, the body first. */
  partsOf: (id: string) => readonly string[];
  /** The shared vertex-colour material the manifest says the model belongs on (not for atlas models). */
  materialOf: (id: string) => ModelMaterial;
  /** The atlas group of a textured model, or undefined for a vertex-colour model. */
  atlasGroupOf: (id: string) => string | undefined;
  /**
   * The one material of an atlas group (the same object on every call), or undefined when the
   * group's pictures did not load. The set owns it: skip it when disposing a scene built from it.
   */
  atlasMaterial: (group: string) => MeshStandardMaterial | undefined;
  /** The material `atlasMaterial` has made for the group so far, if any; creates nothing (for cleanup code). */
  existingAtlasMaterial: (group: string) => MeshStandardMaterial | undefined;
  /**
   * Frees the loaded geometries and the atlas materials, and lets go of the atlas pictures (the
   * geometries handed out by `geometryOf` are not affected). Safe to call twice: the pictures are
   * given back once, so a second call cannot free pictures another set has loaded since.
   */
  dispose: () => void;
}

/** The parts of a loaded glTF scene by node name (transforms are applied; the baked ones are identity). */
export function modelFromScene(scene: Object3D): ModelSource {
  scene.updateMatrixWorld(true);
  const parts = new Map<string, BufferGeometry>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    // Quantized normals and colours (docs/adr/0023) become floats before the transform touches them.
    const geometry = floatAttributes(object.geometry.clone()).applyMatrix4(object.matrixWorld);
    // The geometry the loader made is no longer needed once it is copied.
    object.geometry.dispose();
    parts.set(object.name, geometry);
  });
  // The body comes first, then the other parts.
  return new Map(
    [...parts].sort(([a], [b]) => Number(b === MODEL_BODY_PART) - Number(a === MODEL_BODY_PART)),
  );
}

/** A `ModelSet` over loaded sources and, for atlas models, the loaded pictures of their groups. */
export function createModelSet(
  sources: ReadonlyMap<string, ModelSource>,
  atlases: ReadonlyMap<string, AtlasTextures> = new Map(),
): ModelSet {
  const materials = new Map<string, MeshStandardMaterial>();
  let disposed = false;
  const sourceOf = (id: string): ModelSource => {
    const source = sources.get(id);
    if (!source) throw new Error(`Model "${id}" is not loaded`);
    return source;
  };
  return {
    has: (id) => sources.has(id),
    geometryOf: (id, part) => {
      const source = sourceOf(id);
      const names = part === undefined ? [...source.keys()] : [part];
      const geometries = names.map((name) => {
        const geometry = source.get(name);
        if (!geometry) throw new Error(`Model "${id}" has no part "${name}"`);
        const prepared = prepare(geometry.clone());
        return modelEntry(id)?.atlas ? paint(prepared, ATLAS_VERTEX_COLOR) : prepared;
      });
      const [only] = geometries;
      return geometries.length === 1 && only ? only : mergeOrThrow(geometries, id);
    },
    boundsOf: (id) => {
      const box = new Box3();
      for (const geometry of sourceOf(id).values()) {
        geometry.computeBoundingBox();
        if (geometry.boundingBox) box.union(geometry.boundingBox);
      }
      return box;
    },
    partsOf: (id) => [...sourceOf(id).keys()],
    materialOf: (id) => {
      const entry = modelEntry(id);
      if (!entry) throw new Error(`Model "${id}" is not in the manifest`);
      if (!entry.material) throw new Error(`Model "${id}" is textured: use atlasMaterial`);
      return entry.material;
    },
    atlasGroupOf: (id) => modelEntry(id)?.atlas?.group,
    atlasMaterial: (group) => {
      const existing = materials.get(group);
      if (existing) return existing;
      const textures = atlases.get(group);
      if (!textures) return undefined;
      const material = createAtlasMaterial(textures);
      materials.set(group, material);
      return material;
    },
    existingAtlasMaterial: (group) => materials.get(group),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      for (const source of sources.values()) {
        for (const geometry of source.values()) geometry.dispose();
      }
      for (const material of materials.values()) material.dispose();
      materials.clear();
      for (const textures of atlases.values()) releaseAtlasTextures(textures);
    },
  };
}

/** A set with no models: every builder draws its procedural version. */
export function emptyModelSet(): ModelSet {
  return createModelSet(new Map());
}
