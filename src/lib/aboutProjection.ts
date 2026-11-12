import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import type { About } from "@/content/schema";

import type { DocumentProjection, ProjectionSection } from "./projection";

/**
 * The About page for the wall of the About room (docs/adr/0015): the heading and the greeting on
 * top, then the introduction, the short facts and, once it is real text, the longer one under
 * "Daha Fazla". Sample text (`more.placeholder`) is never projected: the page marks it with a
 * badge, a picture on a wall could not. Pure.
 */
export function aboutProjection(about: About): DocumentProjection {
  const sections: ProjectionSection[] = [
    {
      id: "intro",
      heading: ROOM_SCREEN_TEXT.aboutIntro,
      blocks: [{ kind: "paragraph", text: about.intro }],
    },
    {
      id: "facts",
      heading: ROOM_SCREEN_TEXT.aboutFacts,
      blocks: about.facts.map((fact) => ({ kind: "bullet", text: fact.label })),
    },
  ];
  if (!about.more.placeholder) {
    sections.push({
      id: "more",
      heading: ROOM_SCREEN_TEXT.aboutMore,
      blocks: about.more.paragraphs.map((text) => ({ kind: "paragraph", text })),
    });
  }
  return {
    name: about.heading,
    title: about.greeting,
    contact: [],
    sections,
    columns: ROOM_SCREEN.columns.about,
    maxScale: ROOM_SCREEN.maxScale.about,
  };
}
