import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { useThree } from "@react-three/fiber";

import type { QualityTier } from "@/config/quality";
import { useNavigationStore } from "@/store/navigation";

import { CameraRig } from "./camera/CameraRig";
import { Character } from "./character/Character";
import { QueuedMarker } from "./character/QueuedMarker";
import { TargetMarker } from "./character/TargetMarker";
import { DoorController, createDoorOpenings } from "./doors/DoorController";
import { DoorLight } from "./doors/DoorLight";
import { PointerInput } from "./input/PointerInput";
import { HouseHighlight } from "./interaction/HouseHighlight";
import { NavigationBridge } from "./interaction/NavigationBridge";
import { createInitialPlayerSim } from "./interaction/spawn";
import { useQualityPlan } from "./core/useQualityPlan";
import { LabelProjector } from "./labels/LabelProjector";
import { TransitionDriver } from "./transition/TransitionDriver";
import { createTransitionState } from "./transition/state";
import { Atmosphere } from "./world/Atmosphere";
import { Boats } from "./world/Boats";
import { Clouds } from "./world/Clouds";
import { Lighting } from "./world/Lighting";
import { Sea } from "./world/Sea";
import { Sky } from "./world/Sky";
import { usePostProcessingEnabled } from "./world/usePostProcessingEnabled";
import { useResourceTier } from "./world/useResourceTier";
import { useWorldResources } from "./world/useWorldResources";
import { WorldMotion } from "./world/WorldMotion";

// Development tools: the import sits behind a build-time constant, so production drops the chunk.
const DevTools: ComponentType | null =
  process.env.NODE_ENV !== "production" ? lazy(() => import("./dev/DevTools")) : null;

// Bloom and vignette (high tier only): their own chunk, requested only when they will run.
const PostFX = lazy(() => import("./world/PostFX"));

export interface ExperienceProps {
  tier: QualityTier;
  /**
   * The visitor is on the square. Off the square the canvas is only paused, so the composer's
   * render targets (~100 MB at a laptop size, docs/adr/0011) are released and built again on return.
   */
  active: boolean;
}

/** The town square: atmosphere, lights, sky, sea, the built world, the player and the camera. */
export function Experience({ tier, active }: ExperienceProps) {
  // The world is built for `buildTier`: the first tier, or the visitor's locked tier once they chose one
  // (then a change rebuilds it in the background and swaps it in; docs/adr/0011, addendum).
  const { locked } = useQualityPlan();
  const buildTier = useResourceTier(tier, locked);
  const { world, materials } = useWorldResources(buildTier, tier);
  const getState = useThree((state) => state.get);
  // The shadow map is drawn once: a new world (other foliage) needs a new one.
  useEffect(() => {
    getState().gl.shadowMap.needsUpdate = true;
  }, [world, getState]);
  // The player lives as long as this component: one plain object, stepped by the frame loop. It
  // starts in the middle of the plaza, or at the door of the house the visitor came back from.
  const [sim] = useState(() => {
    const { lastHouseId, phase } = useNavigationStore.getState();
    return createInitialPlayerSim(lastHouseId, phase === "exiting");
  });
  const [transition] = useState(createTransitionState);
  const [openings] = useState(createDoorOpenings);
  const postFx = usePostProcessingEnabled(tier) && active;

  return (
    <>
      <TransitionDriver state={transition} />
      <CameraRig sim={sim} transition={transition} />
      <PointerInput sim={sim} />
      <NavigationBridge sim={sim} />
      <Atmosphere />
      <Lighting tier={tier} />
      <Sky />
      <Sea tier={tier} />
      <Clouds tier={buildTier} materials={materials} />
      {/* The shared geometry and materials belong to useWorldResources, not to this element. */}
      <primitive object={world} dispose={null} />
      <HouseHighlight world={world} />
      <DoorController world={world} sim={sim} openings={openings} />
      <DoorLight openings={openings} />
      <LabelProjector world={world} />
      <Boats world={world} />
      <WorldMotion world={world} />
      <Character sim={sim} materials={materials} />
      <TargetMarker sim={sim} />
      <QueuedMarker />
      {postFx ? (
        <Suspense fallback={null}>
          <PostFX materials={materials} />
        </Suspense>
      ) : null}
      {DevTools ? (
        <Suspense fallback={null}>
          <DevTools />
        </Suspense>
      ) : null}
    </>
  );
}
