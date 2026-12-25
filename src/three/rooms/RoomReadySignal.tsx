import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";

import { ROOM_TIMING } from "@/config/interiorRooms";
import { FRAME_PRIORITY } from "@/config/scene";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { precompileAsync, stageOf } from "../core/precompile";

/**
 * Says that the room is on the screen, once, after a few frames have really been drawn (the first
 * one asks for the static shadow). Until the shaders of the room, and of the view out of its window
 * (`WindowView`), are compiled it holds the render, as `ReadySignal` does for the square: drawn at
 * once, the first frame would wait for one program after another (over three seconds). Two listeners wait
 * for it: the room machine (the toolbar wakes up) and, when the visitor came in through the door,
 * the door transition, whose light stays up until the "page" has painted: here the room is the
 * page (docs/adr/0013), so this stands in for the page's own report.
 */
export function RoomReadySignal() {
  const frames = useRef(0);
  const announced = useRef(false);
  const asked = useRef(false);
  const [compiled, setCompiled] = useState(false);
  const limit = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(limit.current), []);

  useFrame(
    ({ gl, scene, camera }) => {
      if (announced.current) return;
      // Until the scene is ready it holds the render (the shaders are still compiling): frames
      // that run now are not drawn, and must not count.
      if (useSceneStore.getState().status !== "ready") return;
      if (!asked.current) {
        asked.current = true;
        // The square is hidden: only what the room shows, with the room's own lights.
        const stage = stageOf(
          scene.children.filter((child) => child.visible),
          scene,
        );
        const show = () => {
          clearTimeout(limit.current);
          setCompiled(true);
        };
        limit.current = setTimeout(show, ROOM_TIMING.compileHoldMs);
        // For the canvas: a room has no post-processing, and the square's may still be on its way out.
        void precompileAsync(gl, stage, camera, stage, null).then(show);
      }
      if (!compiled) return;
      frames.current += 1;
      // The shadow is static: the new room needs it drawn once.
      if (frames.current === 1) gl.shadowMap.needsUpdate = true;
      if (frames.current < ROOM_TIMING.readyFrames) return;
      announced.current = true;
      useRoomStore.getState().dispatch({ type: "ROOM_READY" });
      const { sequence, dispatch } = useNavigationStore.getState();
      if (
        sequence?.kind === "enter" &&
        sequence.stage === "reveal" &&
        sequence.revealAtMs === null
      ) {
        dispatch({ type: "PAGE_PAINTED", seqId: sequence.seqId, atMs: performance.now() });
      }
    },
    compiled ? 0 : FRAME_PRIORITY.holdRender,
  );

  return null;
}
