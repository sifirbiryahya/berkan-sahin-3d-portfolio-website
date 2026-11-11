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

/** The toolbar's screen button, a click on the screen and Enter in front of it all do this. */
export function openPanel(): void {
  useRoomStore.getState().dispatch({ type: "PANEL_OPENED" });
}

/**
 * Away from the projection screen, back to the middle of the room. If the "Odaya dön" button had
 * the focus it goes away with the zone: the focus moves to the screen button beside it.
 */
export function stepBack(): void {
  const onButton = document.activeElement?.hasAttribute("data-room-step-back") === true;
  useRoomStore.getState().dispatch({ type: "WALK_REQUESTED", target: "spawn" });
  if (onButton) {
    document
      .querySelector<HTMLElement>("[data-room-screen-button]")
      ?.focus({ preventScroll: true });
  }
}

export function closePanel(): void {
  useRoomStore.getState().dispatch({ type: "PANEL_CLOSED" });
}
