import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import type { ContactPage } from "@/content/schema";

import type { DocumentProjection } from "./projection";

/**
 * The Contact page for the wall of the Contact room (docs/adr/0015): the page's heading with a line
 * of the wall's own (the page's speaks of a form below it, which the wall does not have), the quote, and where the form is (a dialog over the room, opened from the
 * toolbar). No address and no phone number: those are published on the CV page and its wall
 * only (docs/adr/0013). Pure.
 */
export function contactProjection(page: ContactPage): DocumentProjection {
  return {
    name: page.heading,
    title: ROOM_SCREEN_TEXT.contactWallIntro,
    contact: [],
    sections: [
      {
        id: "quote",
        heading: ROOM_SCREEN_TEXT.contactQuote,
        blocks: [
          { kind: "paragraph", text: page.quote.text },
          { kind: "paragraph", text: `${ROOM_SCREEN_TEXT.quoteDash} ${page.quote.author}` },
        ],
      },
      {
        id: "write",
        heading: ROOM_SCREEN_TEXT.contactWrite,
        blocks: [{ kind: "paragraph", text: ROOM_SCREEN_TEXT.contactWriteHint }],
      },
    ],
    columns: ROOM_SCREEN.columns.contact,
    maxScale: ROOM_SCREEN.maxScale.contact,
  };
}
