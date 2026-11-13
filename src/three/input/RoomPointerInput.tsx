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

import { applyLook, lookDirection, releaseLook, type RoomLook } from "../camera/fpsMath";
import { cancelTurn, moveOrPlace, type PlayerSim } from "../character/playerSim";
import type { NavGrid } from "../navigation/grid";
import {
  dragFeedView,
  feedSlugAt,
  holdFeedView,
  releaseFeedView,
  scrollFeedView,
  type FeedView,
} from "../rooms/feedScroll";
import { pickRoom, type RoomPick } from "../rooms/roomPick";
import { isPlainLeftClick } from "./command";
import { DragTracker } from "./dragLook";
import { pointerToNdc } from "./groundPick";
import { isLookLocked, lockedDelta, requestLook } from "./pointerLock";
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
 * Everything the pointer does in a walkable room's first-person view (docs/adr/0014,
 * docs/adr/0017):
 *
 * - **the mouse looks like in a game:** a click on the room locks the pointer to it and moving the
 *   mouse then turns the view, no button held; Esc (the browser's) frees it, and it is freed when
 *   a dialog pauses the scene or the visitor leaves. The keys walk (`RoomKeyboardInput`): the mouse
 *   never walks, neither a click on the floor nor a right click. A lock that lands while the room
 *   cannot take it (paused, its form open, being left) is given back at once;
 * - while locked, a click aims with the middle of the view: on the projection it walks to where it
 *   is read from, on the feed of the posts room (docs/adr/0015) it opens the post aimed at, and the
 *   wheel scrolls the feed while it is aimed at;
 * - with the mouse free, a click on a post of the feed opens it; anything else only locks. A drag
 *   still turns the view (where the browser refuses the lock it is the way to look);
 * - a finger drags to look and taps to walk (touch screens have no pointer lock);
 * - nothing while the room is still loading or the visitor is leaving.
 *
 * A pick is a ray met with the room by plain maths (`roomPick`): through the pointer, or from the
 * eye along the view while locked. Only the first finger drags; a second one spoils the tap.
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
    const locked = () => isLookLocked(canvas);
    const unlock = () => {
      if (locked()) document.exitPointerLock();
    };
    /** The room can take the mouse: shown, drawn, not left, no dialog over it. */
    const canLook = () => {
      const state = useRoomStore.getState();
      return roomAcceptsInput(state) && !state.panelOpen && !useSceneStore.getState().paused;
    };

    const pickAt = (clientX: number, clientY: number): RoomPick | null => {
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
    // While locked the cursor is gone: the middle of the view (the crosshair) aims.
    const pickAhead = (): RoomPick | null =>
      pickRoom(
        getState().camera.position,
        lookDirection(look),
        room,
        CHARACTER.input.maxPickDistanceM,
      );

    /** A post of the feed under a pick, if any. */
    const postAt = (result: RoomPick | null): string | null =>
      feed !== null && result?.kind === "screen" ? feedSlugAt(feed, result.v) : null;

    const openPost = (slug: string) => {
      const state = useRoomStore.getState();
      if (roomAcceptsInput(state)) state.dispatch({ type: "POST_OPEN_REQUESTED", slug });
    };

    /** A click with the pointer locked: what the crosshair is on. The floor does nothing. */
    const aimedClick = () => {
      const state = useRoomStore.getState();
      if (!roomAcceptsInput(state)) return;
      const result = pickAhead();
      if (result?.kind !== "screen") return;
      const slug = postAt(result);
      if (slug !== null) openPost(slug);
      else state.dispatch({ type: "WALK_REQUESTED", target: "screen" });
    };

    /** A finger's tap: a post opens, the projection walks to its reading spot, the floor walks. */
    const tap = (result: RoomPick | null) => {
      if (result === null) return;
      const state = useRoomStore.getState();
      if (!roomAcceptsInput(state)) return;
      if (result.kind === "screen") {
        const slug = postAt(result);
        if (slug !== null) openPost(slug);
        else state.dispatch({ type: "WALK_REQUESTED", target: "screen" });
        return;
      }
      moveOrPlace(sim, grid, result.point, prefersReducedMotion());
    };

    const taps = new TapTracker();
    const drag = new DragTracker(INTERACTION.tap.maxMovePx);
    // A drag that started on the feed scrolls it, and where on the picture the pointer last was
    // (null while it is off the picture: it is anchored again where it comes back).
    let feedDrag = false;
    let feedDragV: number | null = null;
    const endFeedDrag = () => {
      // Let go of the feed: it settles on the nearest post (docs/adr/0018).
      if (feedDrag && feed !== null) releaseFeedView(feed);
      feedDrag = false;
      feedDragV = null;
    };
    const feedPoint = (clientX: number, clientY: number): number | null => {
      if (feed === null) return null;
      const result = pickAt(clientX, clientY);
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
    const turn = (dx: number, dy: number, radPerPx: number) => {
      releaseLook(look);
      cancelTurn(sim);
      applyLook(look, dx, dy, radPerPx, PITCH_LIMIT_RAD);
    };

    // No menu over the room, and no command either: the mouse does not walk (docs/adr/0017).
    canvas.addEventListener("contextmenu", (event: MouseEvent) => event.preventDefault(), {
      signal,
    });

    canvas.addEventListener(
      "pointerdown",
      (event: PointerEvent) => {
        const touch = isTouchLike(event.pointerType);
        if (!touch && event.button !== PRIMARY_BUTTON) return;
        if (!roomAcceptsInput(useRoomStore.getState())) return;
        if (!touch && locked()) {
          // A control-click is the Mac's right click: it does nothing here.
          if (isPlainLeftClick(event)) aimedClick();
          return;
        }
        taps.down(event.pointerId, event.clientX, event.clientY, event.timeStamp, event.isPrimary);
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
        if (!isTouchLike(event.pointerType) && locked()) {
          if (!roomAcceptsInput(useRoomStore.getState()) || useSceneStore.getState().paused) return;
          const { maxLockedMovePx, lockedRadPerPx } = ROOM_FPS.look;
          turn(
            lockedDelta(event.movementX, maxLockedMovePx),
            lockedDelta(event.movementY, maxLockedMovePx),
            lockedRadPerPx,
          );
          return;
        }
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
          const touch = isTouchLike(event.pointerType);
          turn(
            delta.dx,
            delta.dy,
            touch ? ROOM_FPS.look.touchRadPerPx : ROOM_FPS.look.mouseRadPerPx,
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
        if (touch) {
          tap(pickAt(event.clientX, event.clientY));
          return;
        }
        // The click that closes the settings (it closes on `click`, after this) must not lock.
        if (!isPlainLeftClick(event) || !canLook()) return;
        // A post under the free cursor opens; any other click hands the mouse to the view.
        const slug = postAt(pickAt(event.clientX, event.clientY));
        if (slug !== null) openPost(slug);
        else requestLook(canvas);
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

    // The wheel scrolls the feed while it is pointed (or, locked, aimed) at; elsewhere the room has
    // no use for it.
    canvas.addEventListener(
      "wheel",
      (event: WheelEvent) => {
        if (feed === null || feed.geometry === null) return;
        // A trackpad pinch arrives as a wheel with Ctrl: it stays the browser's zoom.
        if (event.ctrlKey) return;
        if (useSceneStore.getState().paused || !roomAcceptsInput(useRoomStore.getState())) return;
        const onFeed = locked()
          ? pickAhead()?.kind === "screen"
          : feedPoint(event.clientX, event.clientY) !== null;
        if (!onFeed) return;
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

    // The window lost the pointers (a tab switch, an alert, a system gesture): no contact survives
    // that, and the mouse is given back.
    const forgetContacts = () => {
      taps.reset();
      endDrag();
      unlock();
    };
    window.addEventListener("blur", forgetContacts, { signal });
    document.addEventListener("visibilitychange", forgetContacts, { signal });
    document.addEventListener(
      "pointerlockchange",
      () => {
        // The lock is granted later than asked: by then the room may not take it any more.
        if (locked() && !canLook()) {
          unlock();
          return;
        }
        cursor(
          locked() || !roomAcceptsInput(useRoomStore.getState()) ? CURSOR_DEFAULT : CURSOR_LOOK,
        );
      },
      { signal },
    );
    // A dialog over the scene (the settings, the contact form) or the way out frees the mouse.
    const unsubscribeScene = useSceneStore.subscribe((state) => {
      if (state.paused) unlock();
    });
    const unsubscribeRoom = useRoomStore.subscribe((state) => {
      if (!roomAcceptsInput(state) || state.panelOpen) unlock();
    });

    // Hover: at most one pick per frame, for the free mouse only (a finger does not hover).
    const queued = { x: 0, y: 0 };
    let hasQueued = false;
    let frame = 0;
    const flushHover = () => {
      frame = 0;
      if (!hasQueued) return;
      hasQueued = false;
      if (!roomAcceptsInput(useRoomStore.getState()) || locked()) {
        cursor(CURSOR_DEFAULT);
        return;
      }
      cursor(postAt(pickAt(queued.x, queued.y)) !== null ? CURSOR_SCREEN : CURSOR_LOOK);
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
      unsubscribeScene();
      unsubscribeRoom();
      if (frame !== 0) cancelAnimationFrame(frame);
      endDrag();
      cursor(CURSOR_DEFAULT);
    };
  }, [gl, getState, sim, room, grid, look, feed]);

  // The mouse is given back when the room goes, not when the listeners are rebuilt (the posts
  // room's feed arrives after the room opens: a lock taken before that is kept).
  useEffect(() => {
    const canvas = gl.domElement;
    return () => {
      if (isLookLocked(canvas)) document.exitPointerLock();
    };
  }, [gl]);

  return null;
}
