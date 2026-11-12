"use client";

import { useEffect, useState, type ReactNode } from "react";

import { roomAnnouncement } from "@/components/scene/roomAnnouncement";
import { roomFor, type WalkableRoom } from "@/config/interiorRooms";
import type { HouseId } from "@/config/routes";
import { cx } from "@/lib/cx";
import { useRoomStore } from "@/store/room";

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
 * is open, the content steps aside for the 3D room on the canvas behind the page, seen in the first
 * person, and the room's toolbar is shown. The room shows its content itself (the CV on the wall,
 * docs/adr/0014); the page, with every word of it as text, is one button away ("Sayfa görünümü").
 *
 * Nothing of this exists on the server or before the room is opened, so a page opened directly is
 * exactly the 2D page, with a button to walk the room where one can be shown.
 */
export function InteriorStage({ house, backdrop, className, children }: InteriorStageProps) {
  const room = roomFor(house);
  const inRoom = useRoomStore((state) => state.view === "room" && state.houseId === house);
  const showRoom = room !== null && inRoom;
  useRoomSync();

  return (
    <>
      <div hidden={showRoom}>{backdrop}</div>
      {showRoom ? <RoomHud room={room} /> : null}
      <div
        hidden={showRoom}
        data-testid="interior-content"
        className={cx(
          "relative z-(--z-raised) mx-auto flex min-h-svh w-full max-w-5xl flex-col justify-start px-4 pt-[calc(4rem+var(--safe-top))] pb-8 outline-none sm:px-8 lg:py-16",
          className,
        )}
      >
        {children}
      </div>
      {room !== null && !inRoom ? <WalkRoomButton house={house} /> : null}
      <RoomAnnouncer room={room} />
    </>
  );
}
