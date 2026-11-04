import { lazy, Suspense, type ComponentType } from "react";

import type { QualityTier } from "@/config/quality";

import { CameraRig } from "./camera/CameraRig";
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

/** The town square: atmosphere, lights, sky, sea, the built world and the camera. */
export function Experience({ tier }: ExperienceProps) {
  const { world } = useWorldResources(tier);

  return (
    <>
      <CameraRig />
      <Atmosphere />
      <Lighting tier={tier} />
      <Sky />
      <Sea />
      {/* The shared geometry and materials belong to useWorldResources, not to this element. */}
      <primitive object={world} dispose={null} />
      <Boats world={world} />
      {DevTools ? (
        <Suspense fallback={null}>
          <DevTools />
        </Suspense>
      ) : null}
    </>
  );
}
