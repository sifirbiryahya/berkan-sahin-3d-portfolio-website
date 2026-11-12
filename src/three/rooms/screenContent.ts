import { useMemo } from "react";

import type { HouseId } from "@/config/routes";
import { about } from "@/content/about";
import { contactPage } from "@/content/contact";
import { cv } from "@/content/cv";
import { aboutProjection } from "@/lib/aboutProjection";
import { contactProjection } from "@/lib/contactProjection";
import { cvProjection } from "@/lib/cvProjection";
import type { FeedProjection, RoomProjection } from "@/lib/projection";
import { useRoomContentStore } from "@/store/roomContent";

/**
 * What the projection of a house's room shows (docs/adr/0015): a document built from the content
 * modules (the CV, the About and the Contact pages), or the posts' feed the posts page has handed
 * over (null until it has arrived: the projection is then left out).
 */
export function projectionFor(
  houseId: HouseId,
  feed: FeedProjection | null,
): RoomProjection | null {
  switch (houseId) {
    case "cv":
      return { kind: "document", doc: cvProjection(cv) };
    case "about":
      return { kind: "document", doc: aboutProjection(about) };
    case "contact":
      return { kind: "document", doc: contactProjection(contactPage) };
    case "posts":
      return feed === null ? null : { kind: "feed", feed };
  }
}

/** The projection of a house's room, kept while its content stays the same. */
export function useRoomProjection(houseId: HouseId): RoomProjection | null {
  const feed = useRoomContentStore((state) => (houseId === "posts" ? state.feed : null));
  return useMemo(() => projectionFor(houseId, feed), [houseId, feed]);
}
