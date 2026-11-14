import { useFrame } from "@react-three/fiber";
import { useState } from "react";
import type { Group } from "three";

import { FRAME_PRIORITY } from "@/config/scene";

import { fitScaleForAspect } from "../camera/framing";
import { createSquareDetail, squareDetailLimits, updateSquareDetail } from "./squareDetail";

export interface SquareDetailVisibilityProps {
  /** The built square: its flagged prop groups are shown or hidden by the camera's distance. */
  world: Group;
  /** False while a room is shown: the camera is not on the square then, and the window view needs the props. */
  active: boolean;
}

/**
 * Hides the square's small props (lanterns, planters, benches, wells, flower bushes) when the
 * camera is far from the square, as the far districts' detail is (`updateSquareDetail`); the limits
 * grow with the screen's fit scale. Runs with the districts' visibility each frame. Renders nothing.
 */
export function SquareDetailVisibility({ world, active }: SquareDetailVisibilityProps) {
  const [state] = useState(createSquareDetail);
  const [limits] = useState(() => ({ beyondM: 0, hysteresisM: 0 }));

  useFrame(({ camera, size }) => {
    if (!active) return;
    const scale = fitScaleForAspect(size.width / size.height);
    const { position } = camera;
    updateSquareDetail(state, world, position.x, position.z, squareDetailLimits(scale, limits));
  }, FRAME_PRIORITY.districts);

  return null;
}
