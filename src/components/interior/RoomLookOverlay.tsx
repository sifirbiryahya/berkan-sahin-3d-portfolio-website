"use client";

import { useSyncExternalStore } from "react";

import { ROOM_TEXT } from "@/config/interiorRooms";

function subscribe(onChange: () => void): () => void {
  document.addEventListener("pointerlockchange", onChange);
  return () => document.removeEventListener("pointerlockchange", onChange);
}

/** The room's canvas holds the mouse (docs/adr/0017); the page never knows the canvas itself. */
function lockedToCanvas(): boolean {
  return document.pointerLockElement instanceof HTMLCanvasElement;
}

function usePointerLocked(): boolean {
  return useSyncExternalStore(subscribe, lockedToCanvas, () => false);
}

/**
 * What the mouse does in a walkable room, drawn over the middle of the view (docs/adr/0017): a
 * crosshair while the mouse is locked to the room (it looks around, a click aims with the middle
 * of the view), and with it the reminder that Esc frees it; while it is free, the prompt that a
 * click hands it to the view. Not on a touch screen (no pointer lock there), and not while the room
 * takes no input. Decorative for screen readers: the room's announcement says the same.
 */
export function RoomLookOverlay({ active, coarse }: { active: boolean; coarse: boolean }) {
  const locked = usePointerLocked();
  if (!active || coarse) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0" data-room-look={locked}>
      {locked ? (
        <span className="absolute top-1/2 left-1/2 size-2 -translate-1/2 rounded-full border border-black/40 bg-white/85" />
      ) : null}
      {/* On a narrow window it sits below the sound and settings buttons, not under them. */}
      <p className="absolute inset-x-0 top-3 flex justify-center px-3 max-sm:top-18">
        <span className="rounded-full bg-black/55 px-3 py-1 text-xs text-white">
          {locked ? ROOM_TEXT.lockedPrompt : ROOM_TEXT.lookPrompt}
        </span>
      </p>
    </div>
  );
}
