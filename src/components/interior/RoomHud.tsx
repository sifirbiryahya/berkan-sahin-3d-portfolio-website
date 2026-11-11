"use client";

import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ROOM_TEXT, type WalkableRoom } from "@/config/interiorRooms";
import { roomAcceptsInput, roomMode, useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { leaveRoom, openPanel, showPage, stepBack } from "./roomActions";

/** Controls that take Enter themselves: the room's own Enter shortcut leaves them alone. */
const TAKES_ENTER =
  "a[href], button, input, select, textarea, summary, [contenteditable], [role='button'], [role='link']";

/**
 * The toolbar of a walkable room (docs/adr/0013), and the measure of the part of the screen the
 * room is drawn in. Everything the room offers is a real button here, so the room can be used
 * without a pointer and by a screen reader, for which the canvas does not exist:
 *
 * - "Perdeye git" walks the character to the projection screen; once it stands there the same
 *   button opens the panel (its label changes, the focus stays on it);
 * - "Dışarı çık" leaves for the square; "Sayfa görünümü" shows the 2D page instead of the room;
 * - Enter does what the place the character stands in offers (open the panel, leave), unless the
 *   focus is on a control that takes Enter itself.
 *
 * The layout is the part of the window the page's menu leaves free: the room above (measured and
 * reported to the 3D side, which centres the room there), the toolbar below it.
 */
export function RoomHud({ room }: { room: WalkableRoom }) {
  const active = useRoomStore(roomAcceptsInput);
  const mode = useRoomStore(roomMode);
  const zone = useRoomStore((state) => state.zone);
  const panelOpen = useRoomStore((state) => state.panelOpen);
  const stage = useRef<HTMLDivElement>(null);

  // The free part of the window, as insets of the window: the 3D side fits the room into it.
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

  // Enter: what the place offers. Escape in front of the screen: step back into the room (the
  // camera reads the screen from close by there, and shows little floor to click on). Only while
  // the room takes commands.
  useEffect(() => {
    if (!active || zone === null) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      // A dialog on top (the settings) has the keyboard: what is behind it does not act.
      if (useSceneStore.getState().paused) return;
      if (event.key === "Escape" && zone === "screen") {
        event.preventDefault();
        stepBack();
        return;
      }
      if (event.key !== "Enter") return;
      if (event.target instanceof Element && event.target.closest(TAKES_ENTER) !== null) return;
      event.preventDefault();
      if (zone === "screen") openPanel();
      else leaveRoom();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, zone]);

  const atScreen = zone === "screen";
  const prompt =
    zone === "screen"
      ? `${ROOM_TEXT.enterKey}: ${room.openPanelLabel} · ${ROOM_TEXT.escapeKey}: ${ROOM_TEXT.stepBack}`
      : zone === "exit"
        ? `${ROOM_TEXT.enterKey}: ${ROOM_TEXT.leave}`
        : ROOM_TEXT.hint;

  return (
    <div
      // Under the panel (a modal dialog) the toolbar is out of reach, like the rest of the page.
      inert={panelOpen}
      className="pointer-events-none fixed inset-x-0 top-0 bottom-(--interior-bar-offset) z-(--z-raised) flex flex-col lg:bottom-0 lg:left-72"
    >
      {/* The page's h1 is hidden with the page: the room has its own (the panel brings the page's back). */}
      {panelOpen ? null : <h1 className="sr-only">{room.label}</h1>}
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
                variant={atScreen ? "primary" : "secondary"}
                size="md"
                disabled={!active}
                data-room-screen-button
                onClick={() => {
                  if (atScreen) openPanel();
                  else
                    useRoomStore.getState().dispatch({ type: "WALK_REQUESTED", target: "screen" });
                }}
              >
                {atScreen ? room.openPanelLabel : ROOM_TEXT.goToScreen}
              </Button>
            ) : null}
            {atScreen ? (
              <Button
                variant="secondary"
                size="md"
                disabled={!active}
                data-room-step-back
                onClick={stepBack}
              >
                {ROOM_TEXT.stepBack}
              </Button>
            ) : null}
            <Button variant="secondary" size="md" disabled={!active} onClick={leaveRoom}>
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
