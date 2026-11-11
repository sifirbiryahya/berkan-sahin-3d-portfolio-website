/**
 * The projection screen of a walkable room (docs/adr/0013): what its summary may hold. Plain data;
 * the texture sizes and the colours are added next to it when the screen itself is built.
 */
export const ROOM_SCREEN = {
  summary: {
    /** Rows under the name and the title: the screen is a summary, the panel has the rest. */
    maxRows: 3,
    /** Skills named in the "Yetenekler" row (one per skill group, in the content's order). */
    maxSkills: 6,
    /** Between the values of one row. */
    separator: " · ",
  },
} as const;

/** Turkish labels of the rows the screen can show. */
export const ROOM_SCREEN_TEXT = {
  education: "Eğitim",
  experience: "Deneyim",
  skills: "Yetenekler",
} as const;
