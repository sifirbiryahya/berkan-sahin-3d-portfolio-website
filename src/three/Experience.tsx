import { lazy, Suspense, useState, type ComponentType } from "react";

import { CHARACTER } from "@/config/character";
import type { QualityTier } from "@/config/quality";
import { SPAWN_POINT } from "@/config/world";

import { CameraRig } from "./camera/CameraRig";
import { Character } from "./character/Character";
import { TargetMarker } from "./character/TargetMarker";
import { createPlayerSim } from "./character/playerSim";
import { GroundClickInput } from "./input/GroundClickInput";
import { Atmosphere } from "./world/Atmosphere";
import { Boats } from "./world/Boats";
import { Lighting } from "./world/Lighting";
import { Sea } from "./world/Sea";
import { Sky } from "./world/Sky";
import { useWorldResources } from "./world/useWorldResources";

// Development tools: the import sits behind a build-time constant, so production drops the chunk.
const DevTools: ComponentType | null =
  process.env.NODE_ENV !== "production" ? lazy(() => import("./dev/DevTools")) : null;

export interface ExperienceProps {
  tier: QualityTier;
}

/** The town square: atmosphere, lights, sky, sea, the built world, the player and the camera. */
export function Experience({ tier }: ExperienceProps) {
  const { world } = useWorldResources(tier);
  // The player lives as long as this component: one plain object, stepped by the frame loop.
  const [sim] = useState(() => createPlayerSim(SPAWN_POINT, CHARACTER.spawnYawDeg));

  return (
    <>
      <CameraRig sim={sim} />
      <GroundClickInput sim={sim} />
      <Atmosphere />
      <Lighting tier={tier} />
      <Sky />
      <Sea />
      {/* The shared geometry and materials belong to useWorldResources, not to this element. */}
      <primitive object={world} dispose={null} />
      <Boats world={world} />
      <Character sim={sim} />
      <TargetMarker sim={sim} />
      {DevTools ? (
        <Suspense fallback={null}>
          <DevTools />
        </Suspense>
      ) : null}
    </>
  );
}
