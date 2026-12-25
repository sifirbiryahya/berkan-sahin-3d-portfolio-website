import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import type { Group } from "three";

import { DISTRICT_SHELL, OPEN_DISTRICTS } from "@/config/districts";
import { DISTRICT_ATLAS_GROUPS } from "@/config/models";
import { QUALITY, type QualityTier } from "@/config/quality";
import { FRAME_PRIORITY, MAX_FRAME_DT_S } from "@/config/scene";
import { useActivityStore } from "@/store/activity";
import { useSceneStore } from "@/store/scene";

import { createDistrictsGroup, districtBuildStages } from "../builders/buildDistricts";
import { precompileAsync } from "../core/precompile";
import { getProbe } from "../core/probe";
import { whenIdle } from "../core/whenIdle";
import { disposeObject3D } from "../geometry/dispose";
import { allMaterials, type MaterialSet } from "../materials/createMaterialSet";
import { holdModelSet, releaseModelSet } from "../models/modelCache";
import type { ModelSet } from "../models/modelSet";
import { startDistrictLoad } from "./districtLoad";
import { clearDistricts, recordDistrict, type DistrictState } from "./districtState";
import { fitScaleInUse } from "../camera/closeUp";
import { referenceEye } from "../camera/referenceEye";
import {
  districtViewFor,
  updateDistrictVisibility,
  type DistrictDetailView,
} from "./districtVisibility";
import { runStagedBuild } from "./stagedBuild";
import { useDetailFader } from "./useDetailFader";
import { loadDistrictModels } from "./worldModels";

/** The fine detail is measured from the reference camera: a phone hides what a desktop hides. */
const DETAIL_VIEW: Omit<DistrictDetailView, "reach"> = {
  eye: referenceEye(),
  beyondM: DISTRICT_SHELL.view.detailBeyondM,
  hysteresisM: DISTRICT_SHELL.view.hysteresisM,
};

export interface DistrictsProps {
  /** The built square: the districts are added to it (so lookups by name find them too). */
  world: Group;
  materials: MaterialSet;
  /** The tier the world was built for: the districts' models are loaded for it. */
  buildTier: QualityTier;
  state: DistrictState;
  /** Share of the optional vegetation to build: the tier the world was built for (`QUALITY[tier].foliageScale`). */
  foliageScale: number;
}

/**
 * The districts of the expanding world (docs/adr/0019), built after the square is on the screen.
 * Once the scene is ready their models are downloaded (stage 17A, so the square does not wait for
 * them; `startDistrictLoad`; on a tier change they are in already, `useResourceTier` waits for them, so the
 * districts are gone only for their build), and they are built at an idle moment in small stages
 * (`runStagedBuild`), so neither the cold load nor its blocking time grows. A finished district waits
 * out of sight until its shaders are compiled (in parallel, so no frame freezes); then it is
 * shown, recorded in `state` and the static shadow is drawn again. A rebuilt world (a
 * tier change) or an unmount aborts the build, frees what was built (not the shared materials;
 * geometry that a district only collected in memory, before its last stage, was never on the
 * graphics card) and then lets go of the models. A model that did not load is drawn procedurally.
 *
 * Every frame each district is hidden when the camera is far from it (`districtVisible`); three
 * culls what lies outside the view on top of that. Its fine detail fades (`detailFade.ts`).
 */
export function Districts({ world, materials, buildTier, state, foliageScale }: DistrictsProps) {
  const gl = useThree((three) => three.gl);
  const scene = useThree((three) => three.scene);
  const camera = useThree((three) => three.camera);
  const ready = useSceneStore((scene) => scene.status === "ready");
  // The limits for this screen, rewritten each frame (no allocation).
  const [view] = useState(() => ({ ...DISTRICT_SHELL.view }));
  const detail = useMemo<DistrictDetailView>(
    () => ({ ...DETAIL_VIEW, reach: QUALITY[buildTier].detailReach }),
    [buildTier],
  );

  const fader = useDetailFader();

  useEffect(() => {
    if (!ready) return undefined;
    const container = createDistrictsGroup();
    world.add(container);
    const controller = new AbortController();
    let models: ModelSet | null = null;
    // The page holds back a district's things until it is built ("Bölge yükleniyor…").
    const { setPendingDistricts, settleDistrict } = useActivityStore.getState();
    setPendingDistricts(OPEN_DISTRICTS.map((district) => district.id));
    const build = (loaded: ModelSet) => {
      models = loaded;
      // The stages are made here, so nothing keeps them (and what they collect) once the build is over.
      const stages = districtBuildStages(
        materials,
        (district, group, content) => {
          // Its shaders (the atlas models, the night light pools) are compiled before it is shown,
          // so the frame that first draws it does not freeze (stage 19).
          if (content) content.visible = false;
          void precompileAsync(gl, group, camera, scene).then(() => {
            if (controller.signal.aborted) return;
            if (content) content.visible = true;
            recordDistrict(state, district.id, group);
            getProbe().districtsBuilt = state.groups.size;
            gl.shadowMap.needsUpdate = true;
            settleDistrict(district.id);
          });
        },
        undefined,
        { foliageScale, models: loaded },
      );
      runStagedBuild(container, stages, { signal: controller.signal }).catch((error: unknown) => {
        // A district that cannot be built leaves the square as it is; say why in the console.
        console.error("[districts] The district build failed.", error);
        // Nothing more is coming: the visitor is not kept waiting for it.
        setPendingDistricts([]);
      });
    };
    const cancelLoad = startDistrictLoad({
      load: () => loadDistrictModels(buildTier),
      hold: holdModelSet,
      release: releaseModelSet,
      // The pause keeps the build out of the first interactions; a rebuild replaces districts the
      // visitor was looking at, so it starts at once.
      delayMs: state.builtOnce ? 0 : DISTRICT_SHELL.buildDelayMs,
      whenIdle: (task) => whenIdle(task, DISTRICT_SHELL.buildIdleTimeoutMs),
      onReady: build,
      // Nothing is coming: the visitor is not kept waiting for it.
      onFailed: () => setPendingDistricts([]),
    });
    return () => {
      controller.abort();
      // Its meshes wear their own materials again before they are freed.
      fader.dispose();
      world.remove(container);
      // The atlas materials of the districts' models belong to the model set (it frees them).
      const atlasMaterials = DISTRICT_ATLAS_GROUPS.flatMap((group) => {
        const material = models?.existingAtlasMaterial(group);
        return material ? [material] : [];
      });
      disposeObject3D(container, new Set([...allMaterials(materials), ...atlasMaterials]));
      // After the geometry: the last holder's release frees the models.
      cancelLoad();
      clearDistricts(state);
      setPendingDistricts([]);
      getProbe().districtsBuilt = 0;
      gl.shadowMap.needsUpdate = true;
    };
  }, [ready, world, materials, buildTier, state, gl, scene, camera, foliageScale, fader]);

  useFrame(({ camera, gl: renderer, size }, delta) => {
    // A district that comes back into view was left out of the static shadow map: draw it again.
    const fitScale = fitScaleInUse(size.width / size.height);
    const shown = updateDistrictVisibility(
      state.groups,
      camera.position.x,
      camera.position.z,
      districtViewFor(fitScale, view, DISTRICT_SHELL.view),
      detail,
      fader,
    );
    const fadedIn = fader.step(Math.min(delta, MAX_FRAME_DT_S));
    if (shown || fadedIn) renderer.shadowMap.needsUpdate = true;
  }, FRAME_PRIORITY.districts);

  return null;
}
