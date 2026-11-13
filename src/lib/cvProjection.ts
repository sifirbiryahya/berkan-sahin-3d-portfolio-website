import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import type { Cv } from "@/content/schema";

import type { DocumentProjection, ProjectionBlock, ProjectionSection } from "./projection";

export type { ProjectionBlock } from "./projection";

/**
 * The whole CV as the projector throws it on the wall of the CV room (docs/adr/0014): who (with the
 * owner's photo), where,
 * how to reach them (the e-mail address and the phone number, published on purpose: the owner's
 * decision), and every section of the page. Nothing is shortened here; the layout makes it fit.
 */
export type CvProjection = DocumentProjection;

/** Between the values of one line ("Stajyer · Tersan Shipyard"). */
const SEPARATOR = " · ";

/** "Java (OOP, Collections)" for a skill with a qualifier, "C#" for one without. */
function skillText(skill: { name: string; detail?: string | undefined }): string {
  return skill.detail === undefined ? skill.name : `${skill.name} (${skill.detail})`;
}

/**
 * The CV for the projection: every section of the page, in the order the projection reads (the
 * profile, the education, the experience, the skills, the interests). Pure: the same CV always
 * gives the same projection.
 */
export function cvProjection(cv: Cv): CvProjection {
  const { profile } = cv;
  const sections: ProjectionSection[] = [
    {
      id: "profile",
      heading: ROOM_SCREEN_TEXT.profile,
      blocks: [{ kind: "paragraph", text: profile.goal }],
    },
    {
      id: "education",
      heading: ROOM_SCREEN_TEXT.education,
      blocks: cv.education.items.map((item): ProjectionBlock => ({
        kind: "entry",
        title: item.degree,
        lines: item.period === undefined ? [item.institution] : [item.institution, item.period],
      })),
    },
    {
      id: "experience",
      heading: ROOM_SCREEN_TEXT.experience,
      blocks: cv.experience.items.flatMap((item): ProjectionBlock[] => [
        { kind: "entry", title: [item.role, item.company].join(SEPARATOR), lines: [item.period] },
        ...(item.highlights ?? []).map((text): ProjectionBlock => ({ kind: "bullet", text })),
      ]),
    },
    {
      id: "skills",
      heading: ROOM_SCREEN_TEXT.skills,
      blocks: cv.skills.items.map((group): ProjectionBlock => ({
        kind: "group",
        label: group.name,
        text: group.items.map(skillText).join(SEPARATOR),
      })),
    },
    {
      id: "hobbies",
      heading: ROOM_SCREEN_TEXT.hobbies,
      blocks: cv.hobbies.items.map((item): ProjectionBlock => ({
        kind: "bullet",
        text: item.label,
      })),
    },
  ];

  return {
    name: profile.name,
    title: [profile.title, profile.location].join(SEPARATOR),
    contact: [profile.contact.email, profile.contact.phone],
    sections: sections.filter((section) => section.blocks.length > 0),
    ...(profile.photo === undefined ? {} : { photo: { src: profile.photo.src } }),
    columns: ROOM_SCREEN.columns.cv,
    maxScale: ROOM_SCREEN.maxScale.cv,
  };
}
