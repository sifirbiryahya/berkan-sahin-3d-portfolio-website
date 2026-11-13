"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useCoarsePointer } from "@/components/scene/useCoarsePointer";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ChevronDown, ChevronUp } from "@/components/ui/icons";
import { ROOM_TEXT, type WalkableRoom } from "@/config/interiorRooms";
import { postHref } from "@/config/routes";
import { roomAcceptsInput, roomMode, useRoomStore } from "@/store/room";
import { useSceneStore } from "@/store/scene";

import {
  goToProjection,
  leaveRoom,
  nextPost,
  openPanel,
  previousPost,
  showPage,
} from "./roomActions";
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
 * - "Projeksiyona git" ("Akışa git" in the posts room) walks to where the wall is read from;
 * - in the posts room (docs/adr/0015), "Önceki yazı" and "Sonraki yazı" step through the feed on
 *   the wall and "Yazıyı aç" is a link to the selected post; a post clicked on the wall opens too;
 * - in a room with a dialog (the contact form), its button opens it;
 * - "Dışarı çık" leaves for the square; "Sayfa görünümü" shows the 2D page, which is also the
 *   wall's text for anyone who cannot read the picture (said to screen readers here);
 * - Enter in front of the door leaves, unless the focus is on a control that takes Enter itself.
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

  const walkHint = coarse ? ROOM_TEXT.touchHint : ROOM_TEXT.hint;
  const feedHint = coarse ? ROOM_TEXT.feedTouchHint : ROOM_TEXT.feedHint;
  const prompt =
    zone === "exit"
      ? `${ROOM_TEXT.enterKey}: ${ROOM_TEXT.leave}`
      : hasFeed
        ? `${walkHint} ${feedHint}`
        : walkHint;

  return (
    <div
      // Out of reach (inert) behind the room's dialog, like the menu (docs/adr/0015).
      data-modal-inert
      className="pointer-events-none fixed inset-x-0 top-0 bottom-(--interior-bar-offset) z-(--z-raised) flex flex-col lg:bottom-0 lg:left-72"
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
                {room.text.goToScreen}
              </Button>
            ) : null}
            {hasFeed ? (
              <>
                {/* On a phone the steps are chevrons (their names stay); at the ends of the feed they
                    say so (aria-disabled keeps the focus where a disabled button would drop it). */}
                <Button
                  variant="secondary"
                  size="md"
                  disabled={!active || feed === null}
                  aria-disabled={feed !== null && feed.index === 0 ? true : undefined}
                  leadingIcon={<ChevronUp aria-hidden className="size-4" />}
                  onClick={previousPost}
                >
                  <span className="sr-only sm:not-sr-only">{ROOM_TEXT.feed.previous}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  disabled={!active || feed === null}
                  aria-disabled={feed !== null && feed.index === feed.count - 1 ? true : undefined}
                  leadingIcon={<ChevronDown aria-hidden className="size-4" />}
                  onClick={nextPost}
                >
                  <span className="sr-only sm:not-sr-only">{ROOM_TEXT.feed.next}</span>
                </Button>
                {feed !== null && active ? (
                  // A fixed visible label (the toolbar does not shift with each title); the name
                  // carries the title, and starts with the visible words (WCAG 2.5.3).
                  <ButtonLink
                    href={postHref(feed.slug)}
                    variant="primary"
                    size="md"
                    data-room-open-post
                    aria-label={ROOM_TEXT.feed.open(feed.title)}
                  >
                    {ROOM_TEXT.feed.openShort}
                  </ButtonLink>
                ) : null}
              </>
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
