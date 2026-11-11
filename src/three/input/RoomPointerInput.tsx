import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { Raycaster, Vector2 } from "three";

import { CHARACTER } from "@/config/character";
import { INTERACTION } from "@/config/interaction";
import type { WalkableRoom } from "@/config/interiorRooms";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { roomAcceptsInput, useRoomStore } from "@/store/room";

import { moveOrPlace, type PlayerSim } from "../character/playerSim";
import type { NavGrid } from "../navigation/grid";
import { pickRoom, type RoomPick } from "../rooms/roomPick";
import { isPlainLeftClick } from "./command";
import { pointerToNdc } from "./groundPick";
import { TapTracker, isTouchLike } from "./tap";

// Reused by every event: nothing is created per pointer move or click.
const raycaster = new Raycaster();
const pointer = new Vector2();

/** A mouse click may take as long as it likes but must not turn into a drag. */
const MOUSE_CLICK_LIMITS = {
  maxDurationMs: Infinity,
  longPressMaxMs: Infinity,
  maxMovePx: INTERACTION.tap.maxMovePx,
};

const CURSOR_SCREEN = "pointer";
const CURSOR_DEFAULT = "";

/**
 * Everything the pointer does in a walkable room (docs/adr/0013):
 *
 * - a click (left or right) or a tap on the floor = walk there. Indoors the left click walks too:
 *   there is no house to enter, the floor is the only thing to click;
 * - a click or tap on the projection screen = walk up to it, or open its panel when the character
 *   already stands in front of it;
 * - the mouse over the screen turns the cursor into a pointer;
 * - nothing while the room is still loading, its panel is open or the visitor is leaving.
 *
 * As on the square, a click is a ray through the camera met with the room by plain maths
 * (`roomPick`), and a second finger makes the contact a pinch (the camera zooms), not a tap.
 */
export function RoomPointerInput({
  sim,
  room,
  grid,
}: {
  sim: PlayerSim;
  room: WalkableRoom;
  grid: NavGrid;
}) {
  const gl = useThree((state) => state.gl);
  const getState = useThree((state) => state.get);

  useEffect(() => {
    const canvas = gl.domElement;
    const controller = new AbortController();
    const { signal } = controller;

    const pick = (clientX: number, clientY: number): RoomPick | null => {
      const ndc = pointerToNdc(clientX, clientY, canvas.getBoundingClientRect());
      if (ndc === null) return null;
      // The camera moves in the frame loop; its world matrix is only as fresh as the last render.
      const { camera } = getState();
      camera.updateMatrixWorld();
      pointer.set(ndc.x, ndc.y);
      raycaster.setFromCamera(pointer, camera);
      return pickRoom(
        raycaster.ray.origin,
        raycaster.ray.direction,
        room,
        CHARACTER.input.maxPickDistanceM,
      );
    };

    const command = (result: RoomPick | null) => {
      if (result === null) return;
      const state = useRoomStore.getState();
      if (!roomAcceptsInput(state)) return;
      if (result.kind === "screen") {
        state.dispatch(
          state.zone === "screen"
            ? { type: "PANEL_OPENED" }
            : { type: "WALK_REQUESTED", target: "screen" },
        );
        return;
      }
      moveOrPlace(sim, grid, result.point, prefersReducedMotion());
    };

    const taps = new TapTracker();
    let lastType = "mouse";

    canvas.addEventListener(
      "contextmenu",
      (event: MouseEvent) => {
        event.preventDefault();
        // The Menu key (or Shift+F10) sends a contextmenu with no pointer behind it: not a command.
        if (event.button === 0 && event.detail === 0) return;
        // After a finger the tap has already given the command; the long press only repeats it.
        if (isTouchLike(lastType)) return;
        command(pick(event.clientX, event.clientY));
      },
      { signal },
    );

    canvas.addEventListener(
      "pointerdown",
      (event: PointerEvent) => {
        lastType = event.pointerType;
        taps.down(event.pointerId, event.clientX, event.clientY, event.timeStamp, event.isPrimary);
      },
      { signal },
    );

    canvas.addEventListener(
      "pointerup",
      (event: PointerEvent) => {
        const touch = isTouchLike(event.pointerType);
        const kind = taps.up(
          event.pointerId,
          event.clientX,
          event.clientY,
          event.timeStamp,
          touch ? INTERACTION.tap : MOUSE_CLICK_LIMITS,
        );
        if (kind === null) return;
        // A control-click is a right click, handled by contextmenu.
        if (touch || isPlainLeftClick(event)) command(pick(event.clientX, event.clientY));
      },
      { signal },
    );

    canvas.addEventListener(
      "pointercancel",
      (event: PointerEvent) => taps.cancel(event.pointerId),
      { signal },
    );

    // The window lost the pointers (a tab switch, an alert, a system gesture): no contact survives that.
    const forgetContacts = () => taps.reset();
    window.addEventListener("blur", forgetContacts, { signal });
    document.addEventListener("visibilitychange", forgetContacts, { signal });

    // Hover: at most one pick per frame, for the mouse only (a finger does not hover).
    const queued = { x: 0, y: 0 };
    let hasQueued = false;
    let frame = 0;
    const flushHover = () => {
      frame = 0;
      if (!hasQueued) return;
      hasQueued = false;
      const over =
        roomAcceptsInput(useRoomStore.getState()) && pick(queued.x, queued.y)?.kind === "screen";
      canvas.style.cursor = over ? CURSOR_SCREEN : CURSOR_DEFAULT;
    };
    canvas.addEventListener(
      "pointermove",
      (event: PointerEvent) => {
        if (isTouchLike(event.pointerType)) return;
        queued.x = event.clientX;
        queued.y = event.clientY;
        hasQueued = true;
        if (frame === 0) frame = requestAnimationFrame(flushHover);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerleave",
      () => {
        hasQueued = false;
        canvas.style.cursor = CURSOR_DEFAULT;
      },
      { signal },
    );

    return () => {
      controller.abort();
      if (frame !== 0) cancelAnimationFrame(frame);
      canvas.style.cursor = CURSOR_DEFAULT;
    };
  }, [gl, getState, sim, room, grid]);

  return null;
}
