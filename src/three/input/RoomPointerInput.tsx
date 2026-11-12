import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { Raycaster, Vector2 } from "three";

import { CHARACTER } from "@/config/character";
import { INTERACTION } from "@/config/interaction";
import { ROOM_FPS, type WalkableRoom } from "@/config/interiorRooms";
import { ROOM_FEED } from "@/config/roomScreen";
import { degToRad } from "@/lib/geometry";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { roomAcceptsInput, useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { applyLook, releaseLook, type RoomLook } from "../camera/fpsMath";
import { cancelTurn, moveOrPlace, type PlayerSim } from "../character/playerSim";
import type { NavGrid } from "../navigation/grid";
import {
  dragFeedView,
  feedSlugAt,
  holdFeedView,
  scrollFeedView,
  type FeedView,
} from "../rooms/feedScroll";
import { pickRoom, type RoomPick } from "../rooms/roomPick";
import { isPlainLeftClick } from "./command";
import { DragTracker } from "./dragLook";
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

const PRIMARY_BUTTON = 0;
const CURSOR_SCREEN = "pointer";
const CURSOR_LOOK = "grab";
const CURSOR_DRAGGING = "grabbing";
const CURSOR_DEFAULT = "";
const PITCH_LIMIT_RAD = degToRad(ROOM_FPS.pitchLimitDeg);

/**
 * Everything the pointer does in a walkable room's first-person view (docs/adr/0014):
 *
 * - pressing and dragging (the left mouse button, or a finger) turns the view; the cursor is a
 *   hand that grabs;
 * - a click or a tap that does not drag walks to the spot on the floor; on the projection it walks
 *   to the place it is read from (the keys walk too: `RoomKeyboardInput`);
 * - the right click walks as well (and keeps the browser's menu away);
 * - on the feed of the posts room (docs/adr/0015), the wheel and a drag that starts on the picture
 *   scroll the feed (the post under the pointer follows it), and a click or a tap on a post opens
 *   it;
 * - nothing while the room is still loading or the visitor is leaving.
 *
 * A click is a ray through the camera met with the room by plain maths (`roomPick`). Only the first
 * finger drags; a second one spoils the tap and is otherwise ignored.
 */
export function RoomPointerInput({
  sim,
  room,
  grid,
  look,
  feed,
}: {
  sim: PlayerSim;
  room: WalkableRoom;
  grid: NavGrid;
  look: RoomLook;
  /** The feed on the wall, when the room has one. */
  feed: FeedView | null;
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

    // `opens`: a left click or a tap on a post opens it; a right click only walks (docs/adr/0014).
    const command = (result: RoomPick | null, opens = true) => {
      if (result === null) return;
      const state = useRoomStore.getState();
      if (!roomAcceptsInput(state)) return;
      if (result.kind === "screen") {
        const slug = feed === null || !opens ? null : feedSlugAt(feed, result.v);
        if (slug !== null) {
          state.dispatch({ type: "POST_OPEN_REQUESTED", slug });
          return;
        }
        state.dispatch({ type: "WALK_REQUESTED", target: "screen" });
        return;
      }
      moveOrPlace(sim, grid, result.point, prefersReducedMotion());
    };

    const taps = new TapTracker();
    const drag = new DragTracker(INTERACTION.tap.maxMovePx);
    let lastType = "mouse";
    // A drag that started on the feed scrolls it, and where on the picture the pointer last was
    // (null while it is off the picture: it is anchored again where it comes back).
    let feedDrag = false;
    let feedDragV: number | null = null;
    const endFeedDrag = () => {
      feedDrag = false;
      feedDragV = null;
    };
    const feedPoint = (clientX: number, clientY: number): number | null => {
      if (feed === null) return null;
      const result = pick(clientX, clientY);
      return result?.kind === "screen" ? result.v : null;
    };

    const cursor = (value: string) => {
      canvas.style.cursor = value;
    };
    const endDrag = () => {
      drag.reset();
      look.dragging = false;
      endFeedDrag();
    };

    canvas.addEventListener(
      "contextmenu",
      (event: MouseEvent) => {
        event.preventDefault();
        // The Menu key (or Shift+F10) sends a contextmenu with no pointer behind it: not a command.
        if (event.button === 0 && event.detail === 0) return;
        // After a finger the tap has already given the command; the long press only repeats it.
        if (isTouchLike(lastType)) return;
        command(pick(event.clientX, event.clientY), false);
      },
      { signal },
    );

    canvas.addEventListener(
      "pointerdown",
      (event: PointerEvent) => {
        lastType = event.pointerType;
        taps.down(event.pointerId, event.clientX, event.clientY, event.timeStamp, event.isPrimary);
        const touch = isTouchLike(event.pointerType);
        if (!touch && event.button !== PRIMARY_BUTTON) return;
        if (!roomAcceptsInput(useRoomStore.getState())) return;
        if (drag.down(event.pointerId, event.clientX, event.clientY)) {
          feedDragV = feedPoint(event.clientX, event.clientY);
          feedDrag = feedDragV !== null;
          // The feed stops where it is: a drag that starts during an ease does not jump.
          if (feedDrag && feed !== null) holdFeedView(feed);
          // Moves and the lift keep coming here when the pointer leaves the canvas mid-drag.
          try {
            canvas.setPointerCapture(event.pointerId);
          } catch {
            // A pointer the browser no longer knows (lifted already): the drag works without capture.
          }
        }
      },
      { signal },
    );

    canvas.addEventListener(
      "pointermove",
      (event: PointerEvent) => {
        const delta = drag.move(event.pointerId, event.clientX, event.clientY);
        if (delta !== null) {
          if (!roomAcceptsInput(useRoomStore.getState())) {
            endDrag();
            return;
          }
          if (feed !== null && feedDrag) {
            // The feed follows the pointer: the point of the picture under it stays under it. Off
            // the picture it keeps scrolling by the distance moved; back on it, it is anchored anew.
            const geometry = feed.geometry;
            const v = feedPoint(event.clientX, event.clientY);
            if (geometry !== null) {
              if (v === null) dragFeedView(feed, -delta.dy * ROOM_FEED.scroll.dragWidthsPerPx);
              else if (feedDragV !== null) dragFeedView(feed, -(v - feedDragV) * geometry.window);
            }
            feedDragV = v;
            cursor(CURSOR_DRAGGING);
            return;
          }
          look.dragging = true;
          releaseLook(look);
          cancelTurn(sim);
          const touch = isTouchLike(event.pointerType);
          applyLook(
            look,
            delta.dx,
            delta.dy,
            touch ? ROOM_FPS.look.touchRadPerPx : ROOM_FPS.look.mouseRadPerPx,
            PITCH_LIMIT_RAD,
          );
          cursor(CURSOR_DRAGGING);
          return;
        }
        if (drag.dragging || isTouchLike(event.pointerType)) return;
        queueHover(event.clientX, event.clientY);
      },
      { signal },
    );

    canvas.addEventListener(
      "pointerup",
      (event: PointerEvent) => {
        const dragged = drag.up(event.pointerId);
        if (dragged) {
          look.dragging = false;
          cursor(CURSOR_LOOK);
        }
        if (!drag.dragging) endFeedDrag();
        const touch = isTouchLike(event.pointerType);
        const kind = taps.up(
          event.pointerId,
          event.clientX,
          event.clientY,
          event.timeStamp,
          touch ? INTERACTION.tap : MOUSE_CLICK_LIMITS,
        );
        if (kind === null || dragged) return;
        // A control-click is a right click, handled by contextmenu.
        if (touch || isPlainLeftClick(event)) command(pick(event.clientX, event.clientY));
      },
      { signal },
    );

    canvas.addEventListener(
      "pointercancel",
      (event: PointerEvent) => {
        taps.cancel(event.pointerId);
        if (drag.up(event.pointerId)) {
          look.dragging = false;
          cursor(CURSOR_LOOK);
        }
        if (!drag.dragging) endFeedDrag();
      },
      { signal },
    );

    // The wheel scrolls the feed while the pointer is on it; elsewhere the room has no use for it.
    canvas.addEventListener(
      "wheel",
      (event: WheelEvent) => {
        if (feed === null || feed.geometry === null) return;
        // A trackpad pinch arrives as a wheel with Ctrl: it stays the browser's zoom.
        if (event.ctrlKey) return;
        if (useSceneStore.getState().paused || !roomAcceptsInput(useRoomStore.getState())) return;
        if (feedPoint(event.clientX, event.clientY) === null) return;
        event.preventDefault();
        const { scroll } = ROOM_FEED;
        const widths =
          event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? event.deltaY * feed.geometry.window
            : event.deltaY *
              (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? scroll.wheelLinePx : 1) *
              scroll.wheelWidthsPerPx;
        scrollFeedView(feed, widths);
      },
      { signal, passive: false },
    );

    // The window lost the pointers (a tab switch, an alert, a system gesture): no contact survives that.
    const forgetContacts = () => {
      taps.reset();
      endDrag();
    };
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
      if (!roomAcceptsInput(useRoomStore.getState())) {
        cursor(CURSOR_DEFAULT);
        return;
      }
      cursor(pick(queued.x, queued.y)?.kind === "screen" ? CURSOR_SCREEN : CURSOR_LOOK);
    };
    function queueHover(x: number, y: number) {
      queued.x = x;
      queued.y = y;
      hasQueued = true;
      if (frame === 0) frame = requestAnimationFrame(flushHover);
    }
    canvas.addEventListener(
      "pointerleave",
      () => {
        hasQueued = false;
        if (!drag.dragging) cursor(CURSOR_DEFAULT);
      },
      { signal },
    );

    return () => {
      controller.abort();
      if (frame !== 0) cancelAnimationFrame(frame);
      endDrag();
      cursor(CURSOR_DEFAULT);
    };
  }, [gl, getState, sim, room, grid, look, feed]);

  return null;
}
