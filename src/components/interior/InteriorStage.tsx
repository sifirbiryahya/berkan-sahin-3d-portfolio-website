"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { roomAnnouncement } from "@/components/scene/roomAnnouncement";
import { Button } from "@/components/ui/Button";
import { X } from "@/components/ui/icons";
import { roomFor, type WalkableRoom } from "@/config/interiorRooms";
import { HOUSES, type HouseId } from "@/config/routes";
import { cx } from "@/lib/cx";
import { trapTab } from "@/lib/focusTrap";
import type { FeedProjection } from "@/lib/projection";
import { useRoomStore } from "@/store/room";
import { useRoomContentStore } from "@/store/roomContent";
import { useSceneStore } from "@/store/scene";

import { closePanel } from "./roomActions";
import { RoomHud } from "./RoomHud";
import { useRoomSync } from "./useRoomSync";
import { WalkRoomButton } from "./WalkRoomButton";

export interface InteriorStageProps {
  house: HouseId;
  /** The page's backdrop picture (a server component, passed through). */
  backdrop: ReactNode;
  className?: string | undefined;
  /** The posts' feed for the wall of the posts room (read on the server, docs/adr/0015). */
  feed?: FeedProjection | undefined;
  /** Not the house's own page (a post): no room is offered or shown here (docs/adr/0015). */
  subpage?: boolean | undefined;
  children: ReactNode;
}

const PANEL_BUTTON = "[data-room-panel-button]";
/** What lies outside the page's content column and must be out of reach behind the dialog. */
const MODAL_INERT = "[data-modal-inert]";

/** A polite live region for what happens in the room; it exists before its text changes. */
function RoomAnnouncer({ room }: { room: WalkableRoom | null }) {
  const [text, setText] = useState("");

  useEffect(() => {
    if (room === null) return undefined;
    return useRoomStore.subscribe((state, previous) => {
      const next = roomAnnouncement(state, previous, room);
      if (next !== null) setText(next);
    });
  }, [room]);

  return (
    <div aria-live="polite" aria-atomic="true" data-testid="room-announcer" className="sr-only">
      {text}
    </div>
  );
}

/**
 * One interior page in its two views (docs/adr/0013). It is the page it always was: the backdrop
 * and the content column, rendered on the server. When the house has a walkable room and that room
 * is open, the content steps aside for the 3D room on the canvas behind the page, seen in the first
 * person, and the room's toolbar is shown. The room shows its content itself (the CV on the wall,
 * docs/adr/0014); the page, with every word of it as text, is one button away ("Sayfa görünümü").
 *
 * A room with a dialog (the contact room, docs/adr/0015) brings the very same content back over
 * the room as a modal dialog: named after the page, the focus inside it and kept there, Escape and
 * a button close it, the focus returns to the toolbar, the menu behind it is inert and the scene
 * rests meanwhile.
 *
 * Nothing of this exists on the server or before the room is opened, so a page opened directly is
 * exactly the 2D page, with a button to walk the room where one can be shown.
 */
export function InteriorStage({
  house,
  backdrop,
  className,
  feed,
  subpage = false,
  children,
}: InteriorStageProps) {
  const room = subpage ? null : roomFor(house);
  const inRoom = useRoomStore((state) => state.view === "room" && state.houseId === house);
  const panelOpen = useRoomStore((state) => state.panelOpen);
  const showRoom = room !== null && inRoom;
  const dialog = showRoom && panelOpen && room.panel !== null;
  const column = useRef<HTMLDivElement>(null);
  const label = HOUSES.find((entry) => entry.id === house)?.label;
  useRoomSync();

  // The posts page hands its feed to the scene (the posts room draws it on the wall).
  useEffect(() => {
    if (feed !== undefined) useRoomContentStore.getState().setFeed(feed);
  }, [feed]);

  // The dialog is modal: the scene behind it rests, the menu and the settings gear cannot be reached
  // (inert, not just covered), the focus goes in and comes back out. Escape closes it and Tab stays
  // inside it, wherever the focus happens to be (the listener is on the document: the focus may
  // have been moved off the dialog, by a click on its empty part, and Escape must still work).
  useEffect(() => {
    const node = column.current;
    if (!dialog || node === null) return undefined;
    useSceneStore.getState().setPaused(true);
    const behind = Array.from(document.querySelectorAll<HTMLElement>(MODAL_INERT));
    const wasInert = behind.map((element) => element.inert);
    for (const element of behind) element.inert = true;
    node.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        closePanel();
        return;
      }
      trapTab(event, node);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      behind.forEach((element, index) => {
        element.inert = wasInert[index] ?? false;
      });
      useSceneStore.getState().setPaused(false);
      document.querySelector<HTMLElement>(PANEL_BUTTON)?.focus({ preventScroll: true });
    };
  }, [dialog]);

  return (
    <>
      <div hidden={showRoom}>{backdrop}</div>
      {showRoom ? <RoomHud room={room} /> : null}
      {dialog ? (
        // Over the whole page, the menu included: only the dialog can be used while it is open.
        <div
          aria-hidden
          data-testid="room-panel-scrim"
          className="fixed inset-0 z-(--z-modal) bg-background/75"
        />
      ) : null}
      {room !== null && !inRoom ? <WalkRoomButton house={house} /> : null}
      <div
        ref={column}
        hidden={showRoom && !dialog}
        role={dialog ? "dialog" : undefined}
        aria-modal={dialog ? true : undefined}
        aria-label={dialog ? label : undefined}
        tabIndex={dialog ? -1 : undefined}
        data-testid="interior-content"
        className={cx(
          "mx-auto flex min-h-svh w-full max-w-5xl flex-col justify-start px-4 pt-[calc(4rem+var(--safe-top))] pb-8 outline-none sm:px-8 lg:py-16",
          // The dialog scrolls on its own (a tall form on a phone); the room behind it stays put.
          // Beside the menu on wide screens (the room's part of the window), not over it.
          dialog
            ? "fixed inset-0 z-(--z-modal) [scrollbar-gutter:stable] overflow-y-auto overscroll-contain lg:left-72"
            : "relative z-(--z-raised)",
          // Room at the end for "Odayı gez" where it floats over the corner: scrolled to the bottom,
          // nothing of the page stays under it. Kept while the button is not (yet) shown, so
          // nothing shifts when it appears.
          room !== null && !dialog && "pb-24 min-[16rem]:max-lg:pb-8 lg:pb-24",
          className,
        )}
      >
        {dialog && room.panel !== null ? (
          <div className="mb-3 flex justify-end">
            <Button
              variant="secondary"
              size="md"
              leadingIcon={<X aria-hidden className="size-4" />}
              onClick={closePanel}
            >
              {room.panel.closeLabel}
            </Button>
          </div>
        ) : null}
        {children}
      </div>
      <RoomAnnouncer room={room} />
    </>
  );
}
