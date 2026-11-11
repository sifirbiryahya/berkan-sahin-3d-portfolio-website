import { ROOM_SCREEN, ROOM_SCREEN_TEXT } from "@/config/roomScreen";
import type { Cv } from "@/content/schema";

export interface ScreenRow {
  id: "education" | "experience" | "skills";
  label: string;
  value: string;
}

/** What the projection screen of the CV room shows: a few lines, no contact details. */
export interface ScreenSummary {
  name: string;
  title: string;
  rows: readonly ScreenRow[];
}

export interface ScreenSummaryLimits {
  maxRows: number;
  maxSkills: number;
  separator: string;
}

/**
 * The CV boiled down for the screen on the wall of the CV room: who, what, and one line each for
 * the degree, the latest experience and the skills (the first skill of every group). The e-mail
 * address and the phone number are deliberately left out: they belong to the page, not to a
 * texture.
 */
export function screenSummary(
  cv: Cv,
  limits: ScreenSummaryLimits = ROOM_SCREEN.summary,
): ScreenSummary {
  const rows: ScreenRow[] = [];

  const degree = cv.education.items[0];
  if (degree !== undefined) {
    rows.push({
      id: "education",
      label: ROOM_SCREEN_TEXT.education,
      value: [degree.degree, degree.institution].join(limits.separator),
    });
  }

  const latest = cv.experience.items[0];
  if (latest !== undefined) {
    rows.push({
      id: "experience",
      label: ROOM_SCREEN_TEXT.experience,
      value: [latest.role, latest.company, latest.period].join(limits.separator),
    });
  }

  const skills = cv.skills.items
    .flatMap((group) => group.items.slice(0, 1))
    .slice(0, limits.maxSkills)
    .map((skill) => skill.name);
  if (skills.length > 0) {
    rows.push({
      id: "skills",
      label: ROOM_SCREEN_TEXT.skills,
      value: skills.join(limits.separator),
    });
  }

  return {
    name: cv.profile.name,
    title: cv.profile.title,
    rows: rows.slice(0, limits.maxRows),
  };
}
