import { Mesh, MeshBasicMaterial, MeshStandardMaterial, type Material, type Object3D } from "three";

import { DETAIL_FADE } from "@/config/farDetail";
import { rampShare } from "@/lib/ramp";

/**
 * How the things that are only drawn from near come and go. Whoever decides (`updateSquareDetail`,
 * `updateDistrictVisibility`, `updateFarDetail`) says what it wants; what happens then is up to this.
 */
export interface VisibilitySink {
  /** Is the object meant to be seen (it may still be fading out)? */
  wanted: (object: Object3D) => boolean;
  want: (object: Object3D, visible: boolean) => void;
}

/** Shows and hides from one frame to the next. */
export const AT_ONCE: VisibilitySink = {
  wanted: (object) => object.visible,
  want: (object, visible) => {
    object.visible = visible;
  },
};

type FadingMaterial = MeshStandardMaterial | MeshBasicMaterial;

/** A mesh of a fading object with its own (shared) material and the see-through copy of it. */
interface FadingMesh {
  mesh: Mesh;
  source: FadingMaterial;
  faded: FadingMaterial;
}

interface Fade {
  wanted: boolean;
  /** How much of the object is there, 0..1. */
  share: number;
  /** The see-through programs are compiled: the fade may run. */
  ready: boolean;
  meshes: FadingMesh[];
}

/**
 * Starts the compile of an object's programs as its meshes are at the time of the call and resolves
 * when they are done; null where that cannot be had without a stall (the object then pops).
 */
export type CompileInParallel = (object: Object3D) => Promise<void> | null;

export interface DetailFader extends VisibilitySink {
  /** Moves every fade on. Returns whether an object came into view (the static shadow needs it). */
  step: (deltaS: number) => boolean;
  /** Ends every fade now. */
  settle: () => void;
  /** Ends every fade and frees the copies. The fader may be used again. */
  dispose: () => void;
}

function isFadingMaterial(material: Material | Material[]): material is FadingMaterial {
  return material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial;
}

/** Takes the look of the shared material over: the time of day may have changed it since. */
function refresh({ source, faded }: FadingMesh): void {
  faded.copy(source);
  faded.onBeforeCompile = source.onBeforeCompile;
  faded.customProgramCacheKey = source.customProgramCacheKey;
  faded.transparent = true;
  // Both sides in one draw, as the shared material does it: a fade must not cost draw calls.
  faded.forceSinglePass = true;
}

/** The meshes of `object`, with one copy per material. Others (the light pools) stay as they are. */
function fadingMeshes(object: Object3D): FadingMesh[] {
  const copies = new Map<FadingMaterial, FadingMaterial>();
  const meshes: FadingMesh[] = [];
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const source: Material | Material[] = child.material;
    if (!isFadingMaterial(source)) return;
    const faded = copies.get(source) ?? source.clone();
    copies.set(source, faded);
    meshes.push({ mesh: child, source, faded });
  });
  return meshes;
}

function wear(meshes: readonly FadingMesh[], which: "source" | "faded"): void {
  for (const entry of meshes) entry.mesh.material = entry[which];
}

/**
 * Fades objects in and out over `DETAIL_FADE.durationS`. The world shares its materials, so an
 * object that fades wears see-through copies of them for that time only; at rest it is drawn as
 * always. The copies need programs of their own, which are compiled in parallel before a fade runs
 * (the object simply stays as it is until then), so no frame waits for one.
 */
export function createDetailFader(compile: CompileInParallel): DetailFader {
  const fades = new Map<Object3D, Fade>();
  const active = new Set<Object3D>();

  const finish = (object: Object3D, fade: Fade): boolean => {
    const appeared = fade.wanted && !object.visible;
    fade.share = fade.wanted ? 1 : 0;
    object.visible = fade.wanted;
    wear(fade.meshes, "source");
    active.delete(object);
    return appeared;
  };

  const start = (object: Object3D, fade: Fade): void => {
    active.add(object);
    fade.share = object.visible ? 1 : 0;
    fade.ready = false;
    fade.meshes.forEach(refresh);
    // The compile looks at the materials during the call only.
    wear(fade.meshes, "faded");
    const compiled = compile(object);
    wear(fade.meshes, "source");
    if (!compiled) {
      // No fade then: the next step finds it at its end.
      fade.share = fade.wanted ? 1 : 0;
      fade.ready = true;
      return;
    }
    void compiled.then(() => {
      fade.ready = true;
    });
  };

  const stepOne = (object: Object3D, fade: Fade, deltaS: number): boolean => {
    fade.share = rampShare(fade.share, fade.wanted, deltaS, DETAIL_FADE.durationS);
    if (fade.share === (fade.wanted ? 1 : 0)) return finish(object, fade);
    const appeared = !object.visible;
    object.visible = true;
    for (const entry of fade.meshes) {
      entry.mesh.material = entry.faded;
      entry.faded.color.copy(entry.source.color);
      entry.faded.opacity = entry.source.opacity * fade.share;
    }
    return appeared;
  };

  const settle = (): void => {
    for (const object of active) {
      const fade = fades.get(object);
      if (fade) finish(object, fade);
    }
  };

  return {
    wanted: (object) => fades.get(object)?.wanted ?? object.visible,
    want: (object, visible) => {
      const fade = fades.get(object) ?? {
        wanted: object.visible,
        share: object.visible ? 1 : 0,
        ready: false,
        meshes: [],
      };
      if (fade.wanted === visible) return;
      if (!fades.has(object)) {
        fade.meshes = fadingMeshes(object);
        fades.set(object, fade);
      }
      fade.wanted = visible;
      if (!active.has(object)) start(object, fade);
    },
    step: (deltaS) => {
      let appeared = false;
      for (const object of active) {
        const fade = fades.get(object);
        if (fade?.ready && stepOne(object, fade, deltaS)) appeared = true;
      }
      return appeared;
    },
    settle,
    dispose: () => {
      settle();
      for (const { meshes } of fades.values())
        for (const faded of new Set(meshes.map((entry) => entry.faded))) faded.dispose();
      fades.clear();
    },
  };
}
