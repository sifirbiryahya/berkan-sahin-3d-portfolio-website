"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useCoarsePointer } from "@/components/scene/useCoarsePointer";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { Download } from "@/components/ui/icons";
import { ROOM_TEXT, type WalkableRoom } from "@/config/interiorRooms";
import { postHref } from "@/config/routes";
import { roomAcceptsInput, roomMode, useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import { goToProjection, leaveRoom, openPanel, showPage } from "./roomActions";
import { RoomLookOverlay } from "./RoomLookOverlay";

/** Controls that take Enter themselves: the room's own Enter shortcut leaves them alone. */
const TAKES_ENTER =
  "a[href], button, input, select, textarea, summary, [contenteditable], [role='button'], [role='link']";

/**
 * The toolbar of a walkable room (docs/adr/0013, docs/adr/0014), and the measure of the part of
 * the screen the room is drawn in. The room is seen in the first person: the keys walk and the
 * mouse, locked to the room by a click, looks around (the 3D side listens to those; docs/adr/0017). Everything else the room offers is a real button
 * here, so it can be used without a pointer and by a screen reader, for which the canvas does not
 * exist:
 *
 * - "Projeksiyona git" walks to where the wall is read from (not in the posts room);
 * - in the posts room (docs/adr/0015, docs/adr/0018) the feed on the wall has no buttons: the
 *   wheel, a drag or Page Up / Page Down scroll it, and a click on a post or Enter opens it;
 * - in the CV room, "CV'yi İndir" downloads the CV as a PDF;
 * - in a room with a dialog (the contact form), its button opens it;
 * - "Dışarı çık" leaves for the square; "Sayfa görünümü" shows the 2D page, which is also the
 *   wall's text for anyone who cannot read the picture (said to screen readers here);
 * - Enter in front of the door leaves, and elsewhere in the posts room opens the selected post,
 *   unless the focus is on a control that takes Enter itself.
 *
 * The layout is the part of the window the page's menu leaves free: the room above (measured and
 * reported to the 3D side, which centres the view there), the toolbar below it.
 */
export function RoomHud({ room }: { room: WalkableRoom }) {
  const active = useRoomStore(roomAcceptsInput);
  const mode = useRoomStore(roomMode);
  const zone = useRoomStore((state) => state.zone);
  const feed = useRoomStore((state) => state.feed);
  const panelOpen = useRoomStore((state) => state.panelOpen);
  const paused = useSceneStore((state) => state.paused);
  const openRequest = useRoomStore((state) => state.openRequest);
  const router = useRouter();
  const hasFeed = room.screen?.kind === "feed";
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

  // A post chosen on the wall: open its page (the room closes when the path changes). Only a
  // request made while this toolbar is up: one left in the store is not opened again.
  const handledOpen = useRef(useRoomStore.getState().openRequest?.id ?? 0);
  useEffect(() => {
    if (openRequest === null || openRequest.id <= handledOpen.current) return;
    handledOpen.current = openRequest.id;
    router.push(postHref(openRequest.slug));
  }, [openRequest, router]);

  // Enter: in front of the door, leave; elsewhere in the posts room, open the selected post. Only
  // while the room takes commands.
  const atExit = zone === "exit";
  const feedSlug = hasFeed ? (feed?.slug ?? null) : null;
  useEffect(() => {
    if (!active || (!atExit && feedSlug === null)) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.key !== "Enter") return;
      // A dialog on top (the settings) has the keyboard: what is behind it does not act.
      if (useSceneStore.getState().paused) return;
      if (event.target instanceof Element && event.target.closest(TAKES_ENTER) !== null) return;
      event.preventDefault();
      if (atExit) leaveRoom();
      else if (feedSlug !== null)
        useRoomStore.getState().dispatch({ type: "POST_OPEN_REQUESTED", slug: feedSlug });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, atExit, feedSlug]);

  const walkHint = coarse ? ROOM_TEXT.touchHint : ROOM_TEXT.hint;
  const feedHint = coarse ? ROOM_TEXT.feedTouchHint : ROOM_TEXT.feedHint;
  const prompt = atExit
    ? `${ROOM_TEXT.enterKey}: ${ROOM_TEXT.leave}`
    : hasFeed
      ? `${walkHint} ${feedHint}`
      : walkHint;

  return (
    <div
      // Out of reach (inert) behind the room's dialog, like the menu (docs/adr/0015).
      data-modal-inert
      className="pointer-events-none fixed inset-x-0 top-0 bottom-(--interior-bar-offset) z-(--z-raised) flex flex-col [container:room-hud/size] lg:bottom-0 lg:left-72"
    >
      {/* The page's h1 is hidden with the page: the room has its own (and gives it back to the
          page's content while that is open over the room as a dialog). */}
      {panelOpen ? null : (
        <h1 ref={heading} tabIndex={-1} className="sr-only outline-none">
          {room.label}
        </h1>
      )}
      <p className="sr-only">{room.text.textAlternative}</p>
      <div ref={stage} data-room-stage className="relative min-h-0 flex-1">
        <RoomLookOverlay active={active && !panelOpen && !paused} coarse={coarse} />
      </div>
      {/* Never up to the sound and settings buttons: with large text on a small screen the panel
          scrolls instead (WCAG 1.4.4). On a phone on its side it stands beside them. */}
      <div className="flex max-h-[calc(100%-var(--safe-top)-4.25rem)] min-h-0 justify-center px-3 pb-3 sm:pb-4 lg:max-h-full room-low:max-h-full room-low:justify-start room-low:pt-3 room-low:pr-30">
        <GlassPanel
          padding="none"
          role="group"
          aria-label={ROOM_TEXT.toolbarLabel}
          data-testid="room-toolbar"
          data-room-mode={mode ?? ""}
          data-room-zone={zone ?? ""}
          data-feed-slug={feedSlug ?? ""}
          className="pointer-events-auto flex max-w-full flex-col items-center gap-2 overflow-y-auto overscroll-contain p-2"
        >
          <p className="px-2 text-center text-xs text-foreground" data-testid="room-prompt">
            {prompt}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {room.screen !== null && room.text.goToScreen !== null ? (
              <Button
                variant="secondary"
                size="md"
                disabled={!active}
                data-room-screen-button
                onClick={goToProjection}
              >
                {room.text.goToScreen}
              </Button>
            ) : null}
            {room.download !== null ? (
              // A plain anchor: the PDF is a static file, not a route (like the CV page's own).
              <a
                href={room.download.href}
                download={room.download.fileName}
                data-room-download
                className={buttonStyles({ variant: "secondary", size: "md" })}
              >
                <Download aria-hidden className="size-4" />
                {room.download.label}
              </a>
            ) : null}
            {room.panel !== null ? (
              <Button
                variant="primary"
                size="md"
                disabled={!active}
                data-room-panel-button
                onClick={openPanel}
              >
                {room.panel.openLabel}
              </Button>
            ) : null}
            <Button
              variant={atExit ? "primary" : "secondary"}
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
