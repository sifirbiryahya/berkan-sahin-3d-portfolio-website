import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { Raycaster, Vector2 } from "three";

import { CHARACTER } from "@/config/character";
import { CLICK_VOLUMES } from "@/config/navigation";
import { SPAWN_POINT } from "@/config/world";

import type { PlayerSim } from "../character/playerSim";
import { requestMove } from "../character/playerSim";
import { getWorldGrid } from "../navigation/worldGrid";
import { pointerToNdc } from "./groundPick";
import { pickGroundTarget } from "./pickVolumes";

// Reused by every click: nothing is created per event.
const raycaster = new Raycaster();
const pointer = new Vector2();

/**
 * Right click on the canvas = walk there. The browser's context menu is suppressed on the canvas
 * only (the 2D menu, the heading and the rest of the page keep theirs); the left and middle
 * buttons are not listened to (the left click is reserved for interaction, stage 6).
 *
 * The click is turned into a ray through the camera, met with the ground plane (or with a house or
 * the fountain, if the ray enters one first) by plain maths (no scene raycast), planned over the
 * navigation grid and handed to the player. The element's CSS box is used for the coordinates, so
 * the result is right at any device pixel ratio or page zoom.
 */
export function GroundClickInput({ sim }: { sim: PlayerSim }) {
  const gl = useThree((state) => state.gl);
  const getState = useThree((state) => state.get);

  useEffect(() => {
    const canvas = gl.domElement;
    const controller = new AbortController();

    canvas.addEventListener(
      "contextmenu",
      (event: MouseEvent) => {
        event.preventDefault();
        const ndc = pointerToNdc(event.clientX, event.clientY, canvas.getBoundingClientRect());
        if (ndc === null) return;

        // The camera moves in the frame loop; its world matrix is only as fresh as the last render.
        const { camera } = getState();
        camera.updateMatrixWorld();
        pointer.set(ndc.x, ndc.y);
        raycaster.setFromCamera(pointer, camera);
        const hit = pickGroundTarget(
          raycaster.ray.origin,
          raycaster.ray.direction,
          SPAWN_POINT.y,
          CHARACTER.input.maxPickDistanceM,
          CLICK_VOLUMES,
        );
        if (hit !== null) requestMove(sim, getWorldGrid(), hit);
      },
      { signal: controller.signal },
    );
    return () => controller.abort();
  }, [gl, getState, sim]);

  return null;
}
