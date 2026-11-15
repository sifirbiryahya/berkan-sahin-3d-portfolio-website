import { STAND_UP_ATTRIBUTE } from "@/config/usables";

/** Where typing goes: keys pressed there are text, not commands. */
const TAKES_TEXT =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox']";

/** The key went to a place that takes text (a field of a form, an editable region). */
export function typesText(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TAKES_TEXT) !== null;
}

/** Controls a key may be meant for (a voice command typed into a focused button, say). */
const CONTROLS =
  "a[href], button, summary, [role='button'], [role='link'], [role='menuitem'], [role='tab']";

/** The key went to a focused control (a link, a button): its keys are the control's own. */
export function onControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(CONTROLS) !== null;
}

/** The key went to the stand-up button ("Kalk", "İn") or its panel. */
export function onStandUp(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`[${STAND_UP_ATTRIBUTE}]`) !== null;
}

const LETTER_PREFIX = "Key";

/**
 * A letter key (W A S D) that must not walk: on a focused control (a single-character shortcut must
 * not act on a focused button or link), or anywhere while the visitor turned the letters off in the
 * settings (`letterKeys`; WCAG 2.1.4: a single-key shortcut can be turned off). The arrows are not
 * letters: they walk wherever the focus is, unless a control used them itself (`preventDefault`).
 * While the boat is driven the letters also steer from "İn" (the focus lands there on boarding,
 * stage 12E): a letter does not press a button, and the ride is what the keys are for then.
 */
export function letterBlocked(
  code: string,
  target: EventTarget | null,
  lettersOn: boolean,
  driving = false,
): boolean {
  if (!code.startsWith(LETTER_PREFIX)) return false;
  if (!lettersOn) return true;
  return onControl(target) && !(driving && onStandUp(target));
}
