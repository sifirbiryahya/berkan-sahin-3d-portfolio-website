"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { roomAnnouncement } from "@/components/scene/roomAnnouncement";
import { Button } from "@/components/ui/Button";
import { X } from "@/components/ui/icons";
import { ROOM_TEXT, roomFor, type WalkableRoom } from "@/config/interiorRooms";
import { HOUSES, type HouseId } from "@/config/routes";
import { cx } from "@/lib/cx";
import { trapTab } from "@/lib/focusTrap";
import { useRoomStore } from "@/store/room";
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
  children: ReactNode;
}

const SCREEN_BUTTON = "[data-room-screen-button]";
/** What lies outside the page's content column and must be out of reach behind the panel. */
const MODAL_INERT = "[data-modal-inert]";

/** A polite live region for what happens in the room; it exists before its text changes. */
function RoomAnnouncer({ room }: { room: WalkableRoom | null }) {
  const [text, setText] = useState("");

  useEffect(() => {
    if (room === null) return undefined;
    return useRoomStore.subscribe((state, previous) => {
      const next = roomAnnouncement(state, previous, room.label);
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
 * is open, the same content steps aside for the 3D room on the canvas behind the page:
 *
 * - the backdrop and the content are hidden and the room's toolbar is shown;
 * - opening the panel (in front of the projection screen) brings the very same content back as a
 *   modal dialog over the room: named after the page, focus inside it and kept there, Escape and a
 *   button close it, the focus returns to the toolbar, and the scene rests meanwhile.
 *
 * Nothing of this exists on the server or before the room is opened, so a page opened directly is
 * exactly the 2D page, with a button to walk the room where one can be shown.
 */
export function InteriorStage({ house, backdrop, className, children }: InteriorStageProps) {
  const room = roomFor(house);
  const inRoom = useRoomStore((state) => state.view === "room" && state.houseId === house);
  const panelOpen = useRoomStore((state) => state.panelOpen);
  const showRoom = room !== null && inRoom;
  const dialog = showRoom && panelOpen;
  const column = useRef<HTMLDivElement>(null);
  const label = HOUSES.find((entry) => entry.id === house)?.label;
  useRoomSync();

  // The panel is a modal dialog: the scene behind it rests, the menu and the settings gear cannot be
  // reached (inert, not just covered), the focus goes in and comes back out. Escape closes it and
  // Tab stays inside it, wherever the focus happens to be (the listener is on the document: a
  // click on the scrim puts the focus outside the dialog, and Escape must still work).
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
      document.querySelector<HTMLElement>(SCREEN_BUTTON)?.focus({ preventScroll: true });
    };
  }, [dialog]);

  return (
    <>
      <div hidden={showRoom}>{backdrop}</div>
      {showRoom ? <RoomHud room={room} /> : null}
      {dialog ? (
        // Over the whole page, the menu included: only the panel can be used while it is open.
        <div aria-hidden className="fixed inset-0 z-(--z-modal) bg-background/75" />
      ) : null}
      <div
        ref={column}
        hidden={showRoom && !panelOpen}
        role={dialog ? "dialog" : undefined}
        aria-modal={dialog ? true : undefined}
        aria-label={dialog ? label : undefined}
        tabIndex={dialog ? -1 : undefined}
        data-testid="interior-content"
        className={cx(
          "relative mx-auto flex min-h-svh w-full max-w-5xl flex-col justify-start px-4 pt-[calc(4rem+var(--safe-top))] pb-8 outline-none sm:px-8 lg:py-16",
          dialog ? "z-(--z-modal)" : "z-(--z-raised)",
          className,
        )}
      >
        {dialog ? (
          <div className="mb-3 flex justify-end">
            <Button
              variant="secondary"
              size="md"
              leadingIcon={<X aria-hidden className="size-4" />}
              onClick={closePanel}
            >
              {ROOM_TEXT.closePanel}
            </Button>
          </div>
        ) : null}
        {children}
      </div>
      {room !== null && !inRoom ? <WalkRoomButton house={house} /> : null}
      <RoomAnnouncer room={room} />
    </>
  );
}
