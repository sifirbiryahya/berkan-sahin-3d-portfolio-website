"use client";

import { useEffect, useRef } from "react";

import { useCoarsePointer } from "@/components/scene/useCoarsePointer";
import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ROOM_TEXT, type WalkableRoom } from "@/config/interiorRooms";
import { roomAcceptsInput, roomMode, useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { goToProjection, leaveRoom, showPage } from "./roomActions";

/** Controls that take Enter themselves: the room's own Enter shortcut leaves them alone. */
const TAKES_ENTER =
  "a[href], button, input, select, textarea, summary, [contenteditable], [role='button'], [role='link']";

/**
 * The toolbar of a walkable room (docs/adr/0013, docs/adr/0014), and the measure of the part of
 * the screen the room is drawn in. The room is seen in the first person: the keys walk and a drag
 * looks around (the 3D side listens to those). Everything else the room offers is a real button
 * here, so it can be used without a pointer and by a screen reader, for which the canvas does not
 * exist:
 *
 * - "Projeksiyona git" walks to the place the CV on the wall is read from;
 * - "Dışarı çık" leaves for the square; "Sayfa görünümü" shows the 2D page, which is also the CV's
 *   text for anyone who cannot read the picture on the wall (said to screen readers here);
 * - Enter in front of the door leaves, unless the focus is on a control that takes Enter itself.
 *
 * The layout is the part of the window the page's menu leaves free: the room above (measured and
 * reported to the 3D side, which centres the view there), the toolbar below it.
 */
export function RoomHud({ room }: { room: WalkableRoom }) {
  const active = useRoomStore(roomAcceptsInput);
  const mode = useRoomStore(roomMode);
  const zone = useRoomStore((state) => state.zone);
  const coarse = useCoarsePointer();
  const stage = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // The room is ready and the keyboard is nowhere (the button that opened it is gone): it starts on
  // the room's heading, from where Tab reaches the toolbar (WCAG 2.4.3).
  useEffect(() => {
    if (!active) return;
    const focused = document.activeElement;
    if (focused === null || focused === document.body)
      heading.current?.focus({ preventScroll: true });
  }, [active]);

  // The free part of the window, as insets of the window: the 3D side centres the view in it.
  useEffect(() => {
    const element = stage.current;
    if (element === null) return undefined;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      useRoomStore.getState().setInsets({
        left: Math.max(0, rect.left),
        top: Math.max(0, rect.top),
        right: Math.max(0, window.innerWidth - rect.right),
        bottom: Math.max(0, window.innerHeight - rect.bottom),
      });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, []);

  // Enter in front of the door: leave. Only while the room takes commands.
  useEffect(() => {
    if (!active || zone !== "exit") return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.key !== "Enter") return;
      // A dialog on top (the settings) has the keyboard: what is behind it does not act.
      if (useSceneStore.getState().paused) return;
      if (event.target instanceof Element && event.target.closest(TAKES_ENTER) !== null) return;
      event.preventDefault();
      leaveRoom();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, zone]);

  const prompt =
    zone === "exit"
      ? `${ROOM_TEXT.enterKey}: ${ROOM_TEXT.leave}`
      : coarse
        ? ROOM_TEXT.touchHint
        : ROOM_TEXT.hint;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 bottom-(--interior-bar-offset) z-(--z-raised) flex flex-col lg:bottom-0 lg:left-72">
      {/* The page's h1 is hidden with the page: the room has its own. */}
      <h1 ref={heading} tabIndex={-1} className="sr-only outline-none">
        {room.label}
      </h1>
      <p className="sr-only">{ROOM_TEXT.textAlternative}</p>
      <div ref={stage} data-room-stage className="min-h-0 flex-1" />
      <div className="flex justify-center px-3 pb-3 sm:pb-4">
        <GlassPanel
          padding="none"
          role="group"
          aria-label={ROOM_TEXT.toolbarLabel}
          data-testid="room-toolbar"
          data-room-mode={mode ?? ""}
          data-room-zone={zone ?? ""}
          className="pointer-events-auto flex max-w-full flex-col items-center gap-2 p-2"
        >
          <p className="px-2 text-center text-xs text-foreground" data-testid="room-prompt">
            {prompt}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {room.screen !== null ? (
              <Button
                variant="secondary"
                size="md"
                disabled={!active}
                data-room-screen-button
                onClick={goToProjection}
              >
                {ROOM_TEXT.goToScreen}
              </Button>
            ) : null}
            <Button
              variant={zone === "exit" ? "primary" : "secondary"}
              size="md"
              disabled={!active}
              onClick={leaveRoom}
            >
              {ROOM_TEXT.leave}
            </Button>
            <Button variant="text" size="md" disabled={!active} onClick={showPage}>
              {ROOM_TEXT.pageView}
            </Button>
          </div>
        </GlassPanel>
      </div>
    </div>
  );
}
