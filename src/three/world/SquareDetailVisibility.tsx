import { useFrame } from "@react-three/fiber";
import { useMemo, useState } from "react";
import type { Group } from "three";

import { FRAME_PRIORITY } from "@/config/scene";
import { SQUARE_DETAIL } from "@/config/squareDetail";

import { fitScaleInUse } from "../camera/closeUp";
import { referenceEye } from "../camera/referenceEye";
import {
  createSquareDetail,
  createSquareFar,
  squareDetailLimits,
  NO_SQUARE_DETAIL,
  updateSquareDetail,
} from "./squareDetail";
import { createFarDetail, updateFarDetail } from "./farDetail";

export interface SquareDetailVisibilityProps {
  /** The built square: its flagged prop groups are shown or hidden by the camera's distance. */
  world: Group;
  /** False while a room is shown: the camera is not on the square then, and the window view needs the props. */
  active: boolean;
  /** The share of the small props' limits that counts on this tier (`QUALITY[tier].detailReach`). */
  detailReach: number;
}

/**
 * Hides the square's small props (lanterns, planters, benches, wells, flower bushes) when the
 * visitor is far from the square, as the far districts' detail is (`updateSquareDetail`), measured
 * from the reference camera (`referenceEye`: a phone hides what a desktop hides). The large props
 * (fountain, treehouse, bushes, fences) go in a second, further layer (`SQUARE_DETAIL.far`),
 * measured from the camera itself with limits that grow with the screen's fit scale. On the low
 * tier the houses also swap to their far version and the wild flowers hide (`updateFarDetail`).
 * Runs with the districts' visibility each frame. Renders nothing.
 */
export function SquareDetailVisibility({
  world,
  active,
  detailReach,
}: SquareDetailVisibilityProps) {
  // Made anew for a rebuilt world (a tier change): the state holds the old one's props otherwise.
  const { state, farState, lowState } = useMemo(
    () => ({
      world,
      state: createSquareDetail(),
      farState: createSquareFar(),
      lowState: createFarDetail(),
    }),
    [world],
  );
  const [smallLimits] = useState(() => ({ beyondM: 0, hysteresisM: 0 }));
  const [farLimits] = useState(() => ({ beyondM: 0, hysteresisM: 0 }));

  useFrame(({ camera, gl, size }) => {
    if (!active) return;
    const scale = fitScaleInUse(size.width / size.height);
    const { position } = camera;
    const eye = referenceEye();
    const small = eye.wide
      ? NO_SQUARE_DETAIL
      : squareDetailLimits(detailReach, smallLimits, SQUARE_DETAIL.view);
    const smallShown = updateSquareDetail(state, world, eye.x, eye.z, small);
    const farShown = updateSquareDetail(
      farState,
      world,
      position.x,
      position.z,
      squareDetailLimits(scale, farLimits, SQUARE_DETAIL.far),
    );
    updateFarDetail(lowState, world, { camera: position, eye, fitScale: scale });
    // A prop that comes back into view may have been left out of the static shadow map (it is drawn
    // once per region): draw it again, as for a district. The two layers are measured from different
    // points, so either may come back last.
    if (smallShown || farShown) gl.shadowMap.needsUpdate = true;
  }, FRAME_PRIORITY.districts);

  return null;
}
