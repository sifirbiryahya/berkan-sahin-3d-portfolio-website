import { MAIN_CONTENT_ID } from "@/config/site";
import { prefersReducedMotion } from "@/lib/reducedMotion";
import { useNavigationStore } from "@/store/navigation";
import { useRoomStore } from "@/store/room";

/** A control that is about to disappear had the focus: keep the keyboard on the page. */
export function focusMain(): void {
  document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
}

/**
 * Leaves the room for the square: the room machine stops taking commands and the navigation
 * machine runs the same exit as "Meydana Dön" (the light covers the room, then the square is shown
 * with the character at the door; docs/adr/0010). If the navigation machine refuses (the door
 * transition that brought the visitor in is still lifting its light), nothing happens.
 */
export function leaveRoom(): void {
  useRoomStore.getState().dispatch({ type: "EXIT_STARTED" });
  if (!useRoomStore.getState().leaving) return;
  useNavigationStore
    .getState()
    .dispatch({ type: "BACK", atMs: performance.now(), reduced: prefersReducedMotion() });
  if (useNavigationStore.getState().phase !== "exiting") {
    useRoomStore.getState().dispatch({ type: "EXIT_ABORTED" });
  }
}

/** Back to the 2D page of the same house (the room stays one button away). */
export function showPage(): void {
  useRoomStore.getState().dispatch({ type: "ROOM_CLOSED" });
  focusMain();
}

/** Walks to the place the projection is read from (the toolbar's button). */
export function goToProjection(): void {
  useRoomStore.getState().dispatch({ type: "WALK_REQUESTED", target: "screen" });
}

/** The toolbar's steps through the feed on the wall (the posts room, docs/adr/0015). */
export function previousPost(): void {
  useRoomStore.getState().dispatch({ type: "FEED_STEP_REQUESTED", delta: -1 });
}

export function nextPost(): void {
  useRoomStore.getState().dispatch({ type: "FEED_STEP_REQUESTED", delta: 1 });
}

/** The room's dialog (the contact form): opened from the toolbar, closed by its button or Escape. */
export function openPanel(): void {
  useRoomStore.getState().dispatch({ type: "PANEL_OPENED" });
}

export function closePanel(): void {
  useRoomStore.getState().dispatch({ type: "PANEL_CLOSED" });
}
