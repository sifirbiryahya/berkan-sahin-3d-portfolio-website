/** UI constants shared by the design-system components (CLAUDE.md rule 4: no magic numbers). */

export const PERCENT_MAX = 100;

/** Pointer-hover opens a tooltip after this delay; keyboard focus opens it immediately. */
export const TOOLTIP_HOVER_DELAY_MS = 300;
/** Grace period that lets the pointer travel from the trigger onto the tooltip itself. */
export const TOOLTIP_CLOSE_DELAY_MS = 120;

/** From this width the interior menu is a sidebar; below it, a fixed bar covers the viewport bottom. */
export const INTERIOR_SIDEBAR_QUERY = "(min-width: 64rem)";
/** Gap kept between a focused control and the fixed bottom bar, in CSS pixels. */
export const FOCUS_CLEARANCE_PX = 16;

/** Turkish strings that components add on their own (screen-reader text, markers). */
export const UI_TEXT = {
  loading: "yükleniyor",
  placeholderBadge: "Yer tutucu",
} as const;
